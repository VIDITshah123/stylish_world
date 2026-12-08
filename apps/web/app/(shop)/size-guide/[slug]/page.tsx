import { notFound } from "next/navigation";
import { serverApiGet } from "@/lib/server-api";

export const dynamic = "force-dynamic";

export default async function SizeGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let data: {
    chart: {
      name: string;
      headers: string[];
      rows: string[][];
      how_to_measure: string | null;
    };
  };
  try {
    data = await serverApiGet(`/api/v1/catalog/size-charts/${slug}`);
  } catch {
    notFound();
  }

  return (
    <div className="mx-auto max-w-measure px-4 py-12 md:px-0">
      <h1 className="font-display text-[34px] font-normal text-ink md:text-[48px]">
        {data.chart.name}
      </h1>
      {data.chart.how_to_measure ? (
        <p className="mt-4 text-[16px] leading-[26px] text-graphite">
          {data.chart.how_to_measure}
        </p>
      ) : null}

      <div className="mt-8 overflow-x-auto border border-mist">
        <table className="w-full border-collapse text-left text-[14px] tabular-nums">
          <thead>
            <tr className="border-b border-mist bg-fog text-pewter">
              {data.chart.headers.map((h) => (
                <th key={h} className="px-4 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {data.chart.rows.map((row, idx) => (
              <tr key={idx}>
                {row.map((cell, ci) => (
                  <td key={ci} className="px-4 py-3 text-ink">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
