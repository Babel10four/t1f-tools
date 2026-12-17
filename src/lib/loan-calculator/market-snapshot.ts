import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";

export const MARKET_SOURCE_VERSION = "v12.09.26";

type MonthsOfSupplyCity = {
  state: string;
  regionId: number;
  city: string;
  periodEnd: string;
  monthsOfSupply: number | null;
};

type SnapshotRow = {
  last_updated: string;
  data_through: string;
  cities: unknown;
};

function isValidCity(value: unknown, state: string, dataThrough: string): value is MonthsOfSupplyCity {
  if (!value || typeof value !== "object") return false;
  const city = value as Partial<MonthsOfSupplyCity>;
  return city.state === state &&
    Number.isSafeInteger(city.regionId) && (city.regionId ?? 0) > 0 &&
    typeof city.city === "string" && city.city.endsWith(", " + state) &&
    city.periodEnd === dataThrough &&
    (city.monthsOfSupply === null ||
      (typeof city.monthsOfSupply === "number" &&
        Number.isFinite(city.monthsOfSupply) && city.monthsOfSupply >= 0));
}

export async function readMarketSnapshotForState(state: string) {
  const [row] = await getDb().execute<SnapshotRow>(sql`
    SELECT last_updated::text, data_through::text, cities
    FROM t1f_internal.loan_calculator_market_snapshots
    WHERE source_version = ${MARKET_SOURCE_VERSION} AND state = ${state}
  `);
  if (!row || !Array.isArray(row.cities) || row.cities.length === 0 ||
    !row.cities.every((city) => isValidCity(city, state, row.data_through)) ||
    new Set(row.cities.map((city) => city.regionId)).size !== row.cities.length) {
    return null;
  }
  return {
    snapshot: {
      sourceVersion: MARKET_SOURCE_VERSION,
      lastUpdated: row.last_updated,
      dataThrough: row.data_through,
    },
    cities: row.cities,
  };
}
