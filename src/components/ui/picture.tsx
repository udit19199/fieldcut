import Image from "next/image";

const local = (src: string) => src.startsWith("blob:") || src.startsWith("data:") || src.startsWith("/api/");

export function Picture({
  src,
  alt,
  className,
  sizes = "(max-width: 768px) 100vw, 360px",
  eager = false,
}: {
  src: string;
  alt: string;
  className: string;
  sizes?: string;
  eager?: boolean;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      loading={eager ? "eager" : undefined}
      fetchPriority={eager ? "high" : undefined}
      unoptimized={local(src)}
      className={className}
    />
  );
}

export function FullPicture({ src, alt, className }: { src: string; alt: string; className: string }) {
  return (
    <Image src={src} alt={alt} width={1280} height={720} unoptimized={local(src)} className={className} />
  );
}
