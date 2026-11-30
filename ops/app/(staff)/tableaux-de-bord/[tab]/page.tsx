import DashboardsView from "../DashboardsView";

export const dynamic = "force-dynamic";

export default async function DashboardTab({ params, searchParams }: { params: Promise<{ tab: string }>; searchParams: Promise<{ year?: string }> }) {
  const [{ tab }, { year }] = await Promise.all([params, searchParams]);
  return <DashboardsView slug={tab} yRaw={year} />;
}
