import { BIRTH_COUNTRIES, HISTORICAL_BIRTH_COUNTRIES } from "@/lib/birth-countries";

export default function BirthCountryOptions({ selected }: { selected?: string }) {
  return (
    <>
      {selected && !BIRTH_COUNTRIES.includes(selected) && !HISTORICAL_BIRTH_COUNTRIES.includes(selected) && (
        <option value={selected}>{selected}</option>
      )}
      <optgroup label="Countries and territories">
        {BIRTH_COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
      </optgroup>
      <optgroup label="Historical countries and territories">
        {HISTORICAL_BIRTH_COUNTRIES.map((country) => (
          <option key={country} value={country}>{country === "Soviet Union" ? "Soviet Union (USSR)" : country}</option>
        ))}
      </optgroup>
    </>
  );
}
