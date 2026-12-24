"use client";

import { Edit2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/comments/Avatar";
import { formatRelativeTime } from "@/lib/format-time";
import type { CommentData } from "@/components/comments/types";

export interface CommentItemProps {
  comment: CommentData;
  onEdit: (comment: CommentData) => void;
  onDelete: (comment: CommentData) => void;
}

export function CommentItem({ comment, onEdit, onDelete }: CommentItemProps) {
  return (
    <div className="border-t border-line py-5">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex flex-wrap items-center gap-x-3">
          <Avatar nickname={comment.nickname} size={36} />
          <span className="font-semibold">
            {comment.nickname}
          </span>
          <span className="text-[15px] text-mut">
            {comment.createdAt ? formatRelativeTime(comment.createdAt) : ""}
          </span>
        </div>
        <div className="-mr-3 flex text-mut">
          <Button
            variant="ghost"
            size="icon"
            aria-label="댓글 수정"
            onClick={() => onEdit(comment)}
          >
            <Edit2 />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="댓글 삭제"
            onClick={() => onDelete(comment)}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <p className="whitespace-pre-wrap">
        {comment.content}
      </p>
    </div>
  );
}
