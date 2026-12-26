"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { EACH, pageAddress, pageAsked, pagesIn } from "@/lib/paging";
import { Pages } from "./pages";

type Props = { /** Who each row is about, in the order of the rows. */ ids: string[]; ordered?: boolean; className?: string; children: React.ReactNode[] };

function Rows({ ids, ordered, className, children, page, onPage }: Props & { page: number; onPage: (page: number) => void }) {
  const List = ordered ? "ol" : "ul";
  return (
    <>
      <List className={className}>{children.slice(page * EACH, (page + 1) * EACH)}</List>
      <div className="pt-4"><Pages page={page} count={pagesIn(ids.length)} onPage={onPage} /></div>
    </>
  );
}

function Turning(props: Props) {
  const { ids } = props, path = usePathname(), page = pageAsked(useSearchParams().get("page"), ids.length), top = useRef<HTMLDivElement>(null), seek = useRef<string | null>(null);
  // A link such as /contributors#someone opens the page they are on, so links people already shared still work.
  useEffect(() => {
    const find = () => {
      const id = location.hash.slice(1), at = ids.indexOf(id);
      if (at < 0) return;
      const to = Math.floor(at / EACH);
      if (to === pageAsked(new URLSearchParams(location.search).get("page"), ids.length)) return document.getElementById(id)?.scrollIntoView();
      seek.current = id;
      history.replaceState(null, "", `${pageAddress(path, to)}#${id}`);
    };
    find();
    addEventListener("hashchange", find);
    return () => removeEventListener("hashchange", find);
  }, [ids, path]);
  useEffect(() => {
    // Their row may only be there after the page has turned.
    const row = seek.current && document.getElementById(seek.current);
    if (row) { row.scrollIntoView(); seek.current = null; }
  }, [page]);
  const turn = (to: number) => { history.pushState(null, "", pageAddress(path, to)); top.current?.scrollIntoView(); };
  return <div ref={top} className="scroll-mt-20"><Rows {...props} page={page} onPage={turn} /></div>;
}

/** A long list, a page at a time. The page is in the address, so it can be shared and the back button works. Until the address is read, the first page shows. */
export const Paged = (props: Props) => <Suspense fallback={<Rows {...props} page={0} onPage={() => {}} />}><Turning {...props} /></Suspense>;
