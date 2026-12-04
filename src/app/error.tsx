"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="empty-state"><h1>화면을 불러오지 못했습니다</h1><p>잠시 후 다시 조회해 주세요.</p><button className="button" onClick={reset}>다시 조회</button></section>;
}
