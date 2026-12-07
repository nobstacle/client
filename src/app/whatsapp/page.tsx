import type { Metadata } from "next";
import { WhatsappLandingPage } from "@/components/public/WhatsappLandingPage";

export const metadata: Metadata = {
  title: "WhatsApp. Simplified. | Nobstacle",
  description:
    "One platform. Your whole team. Complete control. Manage your WhatsApp Business account as a team, send marketing campaigns, manage approved templates, and track delivery stats and costs.",
  alternates: {
    canonical: "/whatsapp",
  },
  openGraph: {
    title: "WhatsApp. Simplified. | Nobstacle",
    description:
      "Manage your WhatsApp Business account as a team, create and send marketing campaigns, manage approved message templates, and track campaign performance and costs.",
    url: "/whatsapp",
    images: [
      {
        url: "/whatsapp-team-growth-dashboard-4k.webp",
        width: 3840,
        height: 2560,
        alt: "Nobstacle WhatsApp Team Growth Dashboard",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "WhatsApp. Simplified. | Nobstacle",
    description:
      "Your team's WhatsApp communication, all in one place. Less complexity. More communication.",
    images: ["/whatsapp-team-growth-dashboard-4k.webp"],
  },
};

export default function WhatsappPage() {
  return <WhatsappLandingPage />;
}
