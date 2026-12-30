import { MobileVerificationView } from "@/components/verification/MobileVerificationView";

interface VerifyPageProps {
  params: Promise<{ docId: string }>;
  searchParams: Promise<{ vendorId?: string; hash?: string }>;
}

export default async function VerifyDocPage({ params, searchParams }: VerifyPageProps) {
  const { docId } = await params;
  const { vendorId, hash } = await searchParams;

  return (
    <MobileVerificationView
      docId={docId}
      vendorId={vendorId}
      initialHash={hash}
    />
  );
}
