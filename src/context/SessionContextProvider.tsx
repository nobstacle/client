"use client";
import { SessionProvider } from "next-auth/react";
import { usePathname } from "next/navigation";
import * as React from "react";

interface PropsI {
  session: any;
}
export const SessionContextProvider: React.FC<
  React.PropsWithChildren<PropsI>
> = ({ session, children }) => {
  const pathname = usePathname();
  const isClientDisplay =
    pathname === "/client" || pathname?.startsWith("/client/");

  return (
    <SessionProvider
      session={session}
      // On /client (especially inside embedded kiosk WebViews like Neorcha),
      // native mic permission dialogs trigger blur -> focus cycles. Disabling
      // refetchOnWindowFocus prevents transient WebView cookie/fetch glitches
      // from wiping the live session and disconnecting the socket.
      refetchOnWindowFocus={!isClientDisplay}
      refetchWhenOffline={false}
    >
      {children}
    </SessionProvider>
  );
};
