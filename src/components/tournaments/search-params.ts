import {
  parseTournamentListQuery,
  serializeTournamentListQuery,
  type RawSearchParams,
  type TournamentListQuery,
} from "@/modules/tournaments/schemas";

export type SearchParamsLike = {
  keys(): IterableIterator<string>;
  getAll(name: string): string[];
};

export function rawFromSearchParams(params: SearchParamsLike): RawSearchParams {
  const raw: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    raw[key] = values.length === 1 ? values[0] : values;
  }
  return raw;
}

export function queryFromSearchParams(params: SearchParamsLike): TournamentListQuery {
  return parseTournamentListQuery(rawFromSearchParams(params));
}

export function canonicalQuerySearch(query: TournamentListQuery): string {
  return serializeTournamentListQuery(query).toString();
}
