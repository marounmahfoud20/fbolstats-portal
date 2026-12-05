"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { withAdminActivity } from "@/lib/admin-activity";
import { getAdminUserFromCookies } from "@/lib/adminAuth";
import { personPhotoError } from "@/lib/person-photo-upload";
import prisma from "@/lib/prisma";

export async function uploadPersonImage(formData: FormData) {
  const rawId = formData.get("personId");
  const personId = typeof rawId === "string" && /^\d+$/.test(rawId) ? Number(rawId) : 0;
  return withAdminActivity("uploadPersonImage", { personId }, async () => {
    if (!getAdminUserFromCookies(await cookies())) {
      return { ok: false as const, error: "Sign in to upload a profile photo." };
    }
    if (personId <= 0 || personId > 2_147_483_647) {
      return { ok: false as const, error: "The profile could not be found." };
    }

    const file = formData.get("file");
    if (!(file instanceof File)) return { ok: false as const, error: "Choose a profile photo." };
    const error = personPhotoError(file);
    if (error) return { ok: false as const, error };

    const content = Buffer.from(await file.arrayBuffer());
    const contentType = file.type;
    const version = createHash("sha256").update(contentType).update("\0").update(content).digest("hex");
    const image = `/api/person-photos/${personId}?v=${version}`;
    const saved = await prisma.$transaction(async (tx) => {
      const updated = await tx.person.updateMany({ where: { id: personId }, data: { image } });
      if (updated.count === 0) return false;
      const photo = { version, contentType, content };
      await tx.personPhoto.upsert({
        where: { personId },
        create: { personId, ...photo },
        update: photo,
      });
      return true;
    });
    if (!saved) return { ok: false as const, error: "The profile could not be found." };

    revalidatePath(`/admin/people/${personId}`);
    revalidatePath("/admin/people/[id]/membership/[membershipId]", "page");
    return { ok: true as const };
  });
}
