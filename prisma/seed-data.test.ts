import { describe, expect, it } from "vitest";
import seedData from "./seed-data.json";

type SeedProvince = {
  nameFa: string;
  nameEn: string;
  lat: number;
  lng: number;
  cities: [string, string, number, number][];
};

const provinces = (seedData as { provinces: SeedProvince[] }).provinces;

describe("seed data", () => {
  it("contains all 31 Iranian provinces and at least 50 cities", () => {
    expect(provinces).toHaveLength(31);
    const cities = provinces.flatMap((province) => province.cities);
    expect(cities.length).toBeGreaterThanOrEqual(50);
  });

  it("uses unique province and city names and has Tehran with a city", () => {
    expect(new Set(provinces.map((province) => province.nameFa)).size).toBe(31);
    expect(new Set(provinces.map((province) => province.nameEn)).size).toBe(31);

    const tehran = provinces.find((province) => province.nameEn === "Tehran");
    expect(tehran).toBeDefined();
    expect(tehran?.cities.some(([, nameEn]) => nameEn === "Tehran")).toBe(true);

    for (const province of provinces) {
      const cities = province.cities;
      expect(cities.length).toBeGreaterThan(0);
      expect(new Set(cities.map(([nameFa]) => nameFa)).size).toBe(cities.length);
    }
  });

  it("has coordinates inside Iran's bounding box", () => {
    const insideIran = (lat: number, lng: number) => lat >= 25 && lat <= 40 && lng >= 44 && lng <= 64;
    for (const province of provinces) {
      expect(insideIran(province.lat, province.lng)).toBe(true);
      for (const city of province.cities) {
        expect(insideIran(city[2], city[3])).toBe(true);
      }
    }
  });
});
