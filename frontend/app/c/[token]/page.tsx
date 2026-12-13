import { ClarifyPortalClient } from '@/components/portal/clarify-portal-client';

export default async function ClarifyPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  return (
    <main className="min-h-screen bg-[#FAF9F5] text-[#0F172A] dark:bg-[#0A0D12] dark:text-[#F8FAFC]">
      <ClarifyPortalClient token={token} />
    </main>
  );
}
