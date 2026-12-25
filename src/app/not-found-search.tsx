"use client";

import { Search } from "lucide-react";
import { useCallback, useState } from "react";

import { SearchDialog } from "@/components/SearchDialog";
import { Button } from "@/components/ui/button";

/** 404 화면에서 검색 창을 여는 단추. 라우트가 없는 주소에는 머리의 찾기 단추가 없다. */
export function NotFoundSearch() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <Button size="lg" className="noscript:hidden" onClick={() => setOpen(true)}>
        <Search aria-hidden />글 찾기
      </Button>
      <SearchDialog isOpen={open} onClose={close} />
    </>
  );
}
