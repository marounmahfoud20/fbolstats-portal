import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: RouteContext<"/api/club-logos/[id]">) {
  const { id } = await params;
  if (!/^[a-f0-9]{64}$/.test(id)) return new Response(null, { status: 404 });

  const image = await prisma.clubLogoImage.findUnique({ where: { id } });
  if (!image) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(image.content), {
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
