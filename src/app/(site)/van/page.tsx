import { UniversPage, universMetadata } from "@/components/site/UniversPage";

export const metadata = universMetadata("van");

export default function VanPage() {
  return <UniversPage slug="van" />;
}