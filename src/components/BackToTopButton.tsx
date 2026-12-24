"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "./ui/button";

interface BackToTopButtonProps {
  variant: "floating" | "inline";
}

export function BackToTopButton({ variant }: BackToTopButtonProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (variant !== "floating") return;

    function onScroll() {
      setVisible(window.scrollY > 300);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [variant]);

  function handleClick() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (variant === "floating" && !visible) return null;

  return (
    <Button
      variant="secondary"
      size={variant === "floating" ? "icon-lg" : "default"}
      onClick={handleClick}
      aria-label="맨 위로 이동"
      className={variant === "floating" ? "fixed right-5 bottom-5 z-40 border-line" : "mx-auto"}
    >
      <ArrowUp className="size-5" />
      {variant === "inline" && <span>맨 위로</span>}
    </Button>
  );
}
