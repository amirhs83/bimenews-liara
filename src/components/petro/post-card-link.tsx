import Link from "next/link";
import type { ReactNode } from "react";

type Props = { href: string | null; className: string; children: ReactNode };

export default function PostCardLink({ href, className, children }: Props) {
  return href
    ? <Link href={href} className={className}>{children}</Link>
    : <div className={className}>{children}</div>;
}
