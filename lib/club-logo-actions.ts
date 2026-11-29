"use server";

import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { withAdminActivity } from "@/lib/admin-activity";
import { clubLogoMaxBytes, clubLogoTypes } from "@/lib/club-logo-upload";
import prisma from "@/lib/prisma";

function readClubLogoUpload(formData: FormData) {
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: true as const, file: null };
  }
  if (file.size > clubLogoMaxBytes) {
    return { ok: false as const, error: "Choose a logo that is 4 MB or smaller." };
  }
  if (!clubLogoTypes.includes(file.type)) {
    return { ok: false as const, error: "Choose a PNG, JPEG, WebP, GIF, or SVG image." };
  }
  return { ok: true as const, file };
}

async function saveClubLogoUpload(tx: Prisma.TransactionClient, file: File) {
  const content = Buffer.from(await file.arrayBuffer());
  const id = createHash("sha256").update(file.type).update("\0").update(content).digest("hex");
  await tx.$executeRaw`
    INSERT INTO "ClubLogoImage" ("id", "contentType", "content") VALUES (${id}, ${file.type}, ${content})
    ON CONFLICT ("id") DO NOTHING
  `;
  return `/api/club-logos/${id}`;
}

async function lockClubEntity(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT "id" FROM "ClubEntity" WHERE "id" = ${id} FOR UPDATE`;
}

export async function addClubEntityLogoHistory(formData: FormData) {
  return withAdminActivity("addClubEntityLogoHistory", { formData }, async () => {
    const clubEntityId = Number.parseInt((formData.get("clubEntityId") as string) || "", 10);
    if (!clubEntityId) return;
    const upload = readClubLogoUpload(formData);
    if (!upload.ok) return upload;
    const logoFile = upload.file;
    if (!logoFile) return { ok: false as const, error: "Choose a logo to upload." };

    const status = ((formData.get("status") as string) || "active").toLowerCase() === "retired" ? "retired" : "active";
    const startDate = (formData.get("startDate") as string) || null;
    const endDate = (formData.get("endDate") as string) || null;
    const isCurrent = status === "active";

    try {
      await prisma.$transaction(async (tx) => {
        await lockClubEntity(tx, clubEntityId);
        const logoPath = await saveClubLogoUpload(tx, logoFile);
        if (isCurrent) {
          await tx.clubEntityLogoHistory.updateMany({ where: { clubEntityId, isCurrent: true }, data: { isCurrent: false } });
          await tx.clubEntity.update({ where: { id: clubEntityId }, data: { logo: logoPath } });
        }
        await tx.clubEntityLogoHistory.create({ data: { clubEntityId, logoPath, status, startDate, endDate, isCurrent } });
      });
    } catch (error) {
      console.error("Could not add club logo.", error);
      return { ok: false as const, error: "The logo could not be saved. Try again." };
    }

    revalidatePath(`/admin/clubentity/${clubEntityId}`);
    redirect(`/admin/clubentity/${clubEntityId}`);
  });
}

export async function updateClubEntityLogoHistory(formData: FormData) {
  return withAdminActivity("updateClubEntityLogoHistory", { formData }, async () => {
    const clubEntityId = Number.parseInt((formData.get("clubEntityId") as string) || "", 10);
    const logoHistoryId = Number.parseInt((formData.get("logoHistoryId") as string) || "", 10);
    if (!clubEntityId || !logoHistoryId) return;
    const upload = readClubLogoUpload(formData);
    if (!upload.ok) return upload;

    const startDate = (formData.get("startDate") as string) || null;
    const endDate = (formData.get("endDate") as string) || null;
    const where = { id: logoHistoryId, clubEntityId };
    try {
      const updated = await prisma.$transaction(async (tx) => {
        await lockClubEntity(tx, clubEntityId);
        const entry = await tx.clubEntityLogoHistory.findUnique({ where });
        if (!entry) return false;

        const logoPath = upload.file ? await saveClubLogoUpload(tx, upload.file) : entry.logoPath;
        await tx.clubEntityLogoHistory.update({
          where,
          data: { logoPath, startDate, endDate: entry.status === "active" ? null : endDate },
        });
        if (entry.isCurrent) {
          await tx.clubEntity.update({ where: { id: clubEntityId }, data: { logo: logoPath } });
        }
        return true;
      });
      if (!updated) return { ok: false as const, error: "This logo history entry no longer exists." };
    } catch (error) {
      console.error("Could not update club logo.", error);
      return { ok: false as const, error: "The logo could not be saved. Try again." };
    }

    revalidatePath(`/admin/clubentity/${clubEntityId}`);
    redirect(`/admin/clubentity/${clubEntityId}`);
  });
}

export async function deleteClubEntityLogoHistory(formData: FormData) {
  return withAdminActivity("deleteClubEntityLogoHistory", { formData }, async () => {
    const clubEntityId = Number.parseInt((formData.get("clubEntityId") as string) || "", 10);
    const logoHistoryId = Number.parseInt((formData.get("logoHistoryId") as string) || "", 10);
    if (!clubEntityId || !logoHistoryId) return;

    await prisma.$transaction(async (tx) => {
      await lockClubEntity(tx, clubEntityId);
      const deleted = await tx.$queryRaw<Array<{ isCurrent: boolean }>>`
        DELETE FROM "ClubEntityLogoHistory"
        WHERE "id" = ${logoHistoryId} AND "clubEntityId" = ${clubEntityId}
        RETURNING "isCurrent"
      `;
      if (!deleted[0]?.isCurrent) return;

      const nextLogo = await tx.clubEntityLogoHistory.findFirst({
        where: { clubEntityId },
        orderBy: [{ isCurrent: "desc" }, { updatedAt: "desc" }],
        select: { logoPath: true },
      });
      await tx.clubEntity.update({ where: { id: clubEntityId }, data: { logo: nextLogo?.logoPath ?? null } });
    });

    revalidatePath(`/admin/clubentity/${clubEntityId}`);
    redirect(`/admin/clubentity/${clubEntityId}`);
  });
}
