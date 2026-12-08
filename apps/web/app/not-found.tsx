import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <img
        src="/brand/sw-monogram.svg"
        alt=""
        className="mb-6 h-14 w-auto opacity-20"
      />
      <h1 className="font-display text-[36px] font-normal text-ink">
        Page not found
      </h1>
      <p className="mt-2 max-w-[420px] text-[15px] text-pewter">
        The page you are looking for may have moved or no longer exists.
      </p>
      <div className="mt-6">
        <Link href="/">
          <Button variant="secondary">Return home</Button>
        </Link>
      </div>
    </div>
  );
}
