import Image from "next/image";

interface ProfileCardProps {
  name: string;
  handle: string;
  bio: string;
  /** GitHub 조회가 실패하면 null 이다 */
  avatarUrl: string | null;
  htmlUrl: string;
  publicRepos: number;
  followers: number;
}

export function ProfileCard({ name, handle, bio, avatarUrl, htmlUrl, publicRepos, followers }: ProfileCardProps) {
  return (
    <div className="flex items-start gap-8 phone:flex-col phone:gap-5">
      <div className="relative grid size-32 shrink-0 place-items-center overflow-hidden bg-field text-on-field phone:size-24">
        <span aria-hidden className="font-serif text-[44px] font-bold">
          {name.charAt(0).toUpperCase()}
        </span>
        {/* 사진이 늦거나 없으면 뒤의 첫 글자가 보인다 */}
        {avatarUrl && <Image src={avatarUrl} alt="" fill sizes="128px" className="object-cover" />}
      </div>
      <div className="min-w-0">
        <h3 className="flex flex-wrap items-baseline gap-x-3 text-[25px] leading-[1.4]">
          {name}
          <span className="font-mono text-[15px] font-normal tracking-normal text-mut">{handle}</span>
        </h3>
        <p className="mt-2 text-[18px] phone:text-[17px]">
          백엔드 개발자입니다. 이 블로그의 글을 혼자 씁니다.
        </p>
        {bio && <p className="mt-1 text-mut">{bio}</p>}
        <p className="mt-3 flex flex-wrap gap-x-5 text-[16px] text-mut">
          <a
            href={htmlUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-link underline underline-offset-[6px]"
          >
            {htmlUrl.replace(/^https?:\/\//, "")}
            <span className="sr-only"> (새 창에서 열림)</span>
          </a>
          {/* 조회가 실패했을 때 0 을 실제 수처럼 보이지 않는다 */}
          {avatarUrl && (
            <>
              <span>공개 저장소 {publicRepos.toLocaleString("ko")}개</span>
              <span>팔로워 {followers.toLocaleString("ko")}명</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
