import { MobileVerificationView } from "@/components/verification/MobileVerificationView";

interface VerifyIndexPageProps {
  searchParams: Promise<{ docId?: string; vendorId?: string; hash?: string }>;
}

export default async function VerifyIndexPage({ searchParams }: VerifyIndexPageProps) {
  const { docId, vendorId, hash } = await searchParams;

  return (
    <MobileVerificationView
      docId={docId || "doc-coi-default"}
      vendorId={vendorId}
      initialHash={hash}
    />
  );
}
