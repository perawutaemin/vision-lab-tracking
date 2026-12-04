import Image from "next/image";

/** Vision Lab wordmark. Swaps to the white-text version in dark mode. */
export function Logo({ className = "h-8 w-auto", priority = false }: { className?: string; priority?: boolean }) {
  return (
    <>
      <Image src="/logo.png" alt="Vision Lab" width={1000} height={311} priority={priority} className={`${className} dark:hidden`} />
      <Image src="/logo-dark.png" alt="Vision Lab" width={1000} height={311} priority={priority} className={`${className} hidden dark:block`} />
    </>
  );
}
