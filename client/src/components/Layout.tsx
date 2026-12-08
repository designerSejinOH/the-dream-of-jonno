"use client";

import classNames from "classnames";
import { Footer } from "./Footer";
import { Header } from "./Header";

export const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <main className={classNames("relative flex min-h-dvh w-full flex-col")}>
      <Header />
      <div className="flex-1">{children}</div>
      <Footer />
    </main>
  );
};
