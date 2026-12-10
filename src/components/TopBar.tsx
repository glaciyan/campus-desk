import type { ReactNode } from 'react';

interface Props {
  viewLabel: string;
  semesterName: string;
  search: ReactNode;
}

export default function TopBar({ viewLabel, semesterName, search }: Props) {
  return (
    <header className="topbar">
      <div className="topbar__title">
        <h1>{viewLabel}</h1>
        {semesterName && <span className="topbar__area">{semesterName}</span>}
      </div>
      <div className="topbar__search">{search}</div>
    </header>
  );
}
