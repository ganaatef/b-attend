/** Real screens of the product (public/screens), taken from a sample company. */
import Image from "next/image";
import { cn } from "@/lib/utils";

export function PhoneScreen({ src, alt, className, priority }: { src: string; alt: string; className?: string; priority?: boolean }) {
  return (
    <div className={cn("overflow-hidden rounded-[2rem] border-[6px] border-[#0b2545] bg-[#0b2545] shadow-[0_30px_60px_-25px_rgba(5,13,32,0.7)]", className)}>
      <Image src={src} alt={alt} width={640} height={1385} unoptimized priority={priority} className="aspect-[640/1385] w-full rounded-[1.6rem] object-cover object-top" />
    </div>
  );
}

/** Opens at full size, since the text is small on a phone. */
export function DesktopScreen({ src, alt, className, priority }: { src: string; alt: string; className?: string; priority?: boolean }) {
  return (
    <a href={src} target="_blank" rel="noopener" className={cn("block overflow-hidden rounded-xl border border-[#0b2545]/20 bg-white shadow-[0_30px_60px_-25px_rgba(5,13,32,0.55)]", className)}>
      <span aria-hidden="true" className="flex h-6 items-center gap-1.5 bg-[#e3eaf4] px-3">
        <span className="h-2 w-2 rounded-full bg-[#0b2545]/25" />
        <span className="h-2 w-2 rounded-full bg-[#0b2545]/25" />
        <span className="h-2 w-2 rounded-full bg-[#0b2545]/25" />
      </span>
      <Image src={src} alt={alt} width={1600} height={1000} unoptimized priority={priority} className="h-auto w-full" />
    </a>
  );
}
