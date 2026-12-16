import Link from "next/link";
import type { ComponentProps } from "react";
import { LENDER_CALL_GUIDE_TOOL } from "@/app/tools/tools-registry";

/** Keep the current deal open when launching the hosted guide. */
export function ToolLink({ href, children, ...props }: ComponentProps<typeof Link>) {
  if (href !== LENDER_CALL_GUIDE_TOOL.href) {
    return <Link href={href} {...props}>{children}</Link>;
  }
  return (
    <Link href={href} {...props} target="_blank" rel="noopener noreferrer" prefetch={false}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}
