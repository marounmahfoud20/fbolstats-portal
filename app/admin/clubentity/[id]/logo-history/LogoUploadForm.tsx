"use client";

import { useActionState, type ReactNode } from "react";
import { clubLogoMaxBytes } from "@/lib/club-logo-upload";

type UploadResult = { ok: false; error: string } | undefined;

export default function LogoUploadForm({ uploadAction, className, children }: {
  uploadAction: (formData: FormData) => Promise<UploadResult>;
  className: string;
  children: ReactNode;
}) {
  const [result, action, pending] = useActionState<UploadResult, FormData>(async (_previous, formData) => {
    const file = formData.get("logo");
    if (file instanceof File && file.size > clubLogoMaxBytes) {
      return { ok: false, error: "Choose a logo that is 4 MB or smaller." };
    }
    return uploadAction(formData);
  }, undefined);

  return (
    <form action={action} className={className} aria-busy={pending}>
      {children}
      {result?.error && <p role="alert" className="md:col-span-full text-red-700">{result.error}</p>}
    </form>
  );
}
