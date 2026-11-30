import { COUNTRIES } from "./countries";

const alphabetical = new Intl.Collator("en").compare;

// Current birthplace jurisdictions supplement the portal's established country labels.
// https://unstats.un.org/unsd/methodology/m49/
const additionalBirthCountries = [
  "Abkhazia", "American Samoa", "Anguilla", "Antarctica", "Aruba", "Bermuda",
  "Bonaire, Sint Eustatius and Saba", "Bouvet Island", "British Indian Ocean Territory",
  "British Virgin Islands", "Cayman Islands", "Christmas Island", "Cocos (Keeling) Islands",
  "Cook Islands", "Curaçao", "England", "Eswatini", "Falkland Islands", "Faroe Islands", "French Guiana",
  "French Polynesia", "French Southern Territories", "Gibraltar", "Greenland", "Guadeloupe",
  "Guam", "Guernsey", "Heard Island and McDonald Islands", "Hong Kong", "Isle of Man", "Jersey",
  "Macau", "Martinique", "Mayotte", "Montserrat", "New Caledonia", "Niue", "Norfolk Island",
  "Northern Cyprus", "Northern Ireland", "Northern Mariana Islands", "North Macedonia", "Palestine", "Pitcairn Islands", "Puerto Rico",
  "Réunion", "Saint Barthélemy", "Saint Helena, Ascension and Tristan da Cunha", "Saint Martin",
  "Saint Pierre and Miquelon", "Scotland", "Sint Maarten", "Somaliland", "South Georgia and the South Sandwich Islands", "South Ossetia",
  "Svalbard and Jan Mayen", "Tokelau", "Transnistria", "Turks and Caicos Islands", "US Minor Outlying Islands",
  "US Virgin Islands", "Wales", "Wallis and Futuna", "Western Sahara", "Åland Islands",
];

// Historical birthplace jurisdictions and commonly recorded former names in use from 1900 onward.
// https://correlatesofwar.org/data-sets/state-system-membership/
// https://ksgleditsch.com/statelist.html
// https://www.un.org/en/about-us/growth-in-un-membership
// https://www.un.org/dppa/decolonization/history/former-trust-and-nsgts
// https://www.iso.org/iso-3166-country-codes.html
// https://history.state.gov/countries/all
const formerBirthCountries = [
  "Aden Colony", "Aden Protectorate", "Afars and Issas", "Alawite State", "All-Palestine Protectorate", "Allied-occupied Germany",
  "Anglo-Egyptian Sudan", "Armenian SSR", "Austria-Hungary", "Azerbaijan SSR", "Bavaria", "Belgian Congo",
  "Bechuanaland Protectorate", "Belarusian People's Republic",
  "Biafra", "Bohemia and Moravia", "Bophuthatswana", "British Antarctic Territory", "British Borneo", "British Cameroons",
  "British East Africa", "British Guiana", "British Honduras", "British India", "British Malaya",
  "British Somaliland", "British Togoland", "British Western Pacific Territories", "Burma",
  "Byelorussian SSR", "Cambodia (Khmer Republic)", "Canton and Enderbury Islands", "Cape Colony", "Carpatho-Ukraine", "Catalan Republic (1931)",
  "Ceylon", "Chechen Republic of Ichkeria", "Ciskei", "Comoro Islands Territory", "Congo Free State", "Congo-Léopoldville", "Croatia (Independent State of Croatia)",
  "Czech and Slovak Federative Republic", "Czechoslovakia", "Dahomey", "Danish West Indies",
  "Democratic Kampuchea", "Democratic Republic of Afghanistan", "Democratic Republic of Armenia",
  "Democratic Republic of Georgia", "Democratic Republic of Vietnam", "Dervish State", "Dominion of Ceylon",
  "Dominion of India", "Dominion of Newfoundland", "Dominion of Pakistan", "Dutch East Indies", "Dutch Guiana",
  "East Germany", "East Pakistan", "East Turkestan Republic", "Emirate of Bukhara", "Emirate of Cyrenaica",
  "Emirate of Jabal Shammar", "Emirate of Transjordan", "Empire of China (1915–1916)", "Empire of Japan",
  "Estonian SSR", "Ethiopian Empire", "Far Eastern Republic", "Federal Republic of Yugoslavia", "Federated Malay States", "Federation of Arab Emirates of the South",
  "Federation of Malaya", "Federation of Rhodesia and Nyasaland", "Federation of South Arabia", "Fiume (Free State)",
  "Free City of Danzig", "Free Territory of Trieste", "French Algeria", "French Cameroons", "French Congo",
  "French Equatorial Africa", "French Indochina", "French Morocco", "French Somaliland", "French Southern and Antarctic Territories", "French Sudan",
  "French Togoland", "French Upper Volta", "French West Africa", "German Cameroon", "German East Africa",
  "Georgian SSR", "German Empire", "German New Guinea", "German South West Africa", "Gilbert and Ellice Islands", "Gilbert Islands",
  "Gold Coast", "Grand Duchy of Finland", "Greater Lebanon", "Hatay State", "Hawai‘i Territory", "Hejaz", "Hejaz and Nejd",
  "Hungarian Soviet Republic", "Irish Free State", "Italian East Africa", "Italian Eritrea", "Italian Libya",
  "Italian Somaliland", "Jabal Druze State", "Kazakh SSR", "Katanga", "Khanate of Khiva", "Kingdom of Egypt",
  "Kingdom of Greece", "Kingdom of Iraq", "Kingdom of Italy", "Kingdom of Libya", "Kingdom of Montenegro", "Kingdom of Nepal",
  "Kingdom of Romania", "Kingdom of Serbia", "Kingdom of Transjordan",
  "Kingdom of Siam", "Kingdom of Yugoslavia", "Korean Empire", "Kwantung Leased Territory",
  "Kirghiz SSR", "Latvian SSR", "League of Nations Mandate for Syria and Lebanon", "Lebanese Republic (French Mandate)",
  "Lithuanian SSR", "Lithuanian–Byelorussian SSR", "Macedonia", "Malagasy Republic", "Mali Federation", "Manchukuo", "Mandatory Iraq", "Mandatory Palestine", "Mandatory Syria",
  "Memel Territory", "Moldavian SSR", "Mongolian People's Republic", "Moresnet (Neutral)", "Mutawakkilite Kingdom of Yemen", "Nagorno-Karabakh (Artsakh)", "Natal Colony",
  "Nazi Germany", "Nejd", "Netherlands Antilles", "Netherlands New Guinea", "New Hebrides", "Newfoundland",
  "North Borneo", "North Vietnam", "North Yemen", "Northern Rhodesia", "Nyasaland", "Orange Free State",
  "Orange River Colony", "Ottoman Empire", "Panama Canal Zone", "Papua (Territory)", "People's Republic of Kampuchea",
  "Persia", "Philippines (Commonwealth)", "Portuguese Angola", "Portuguese Guinea", "Portuguese India",
  "Portuguese Macau", "Portuguese Mozambique", "Portuguese Timor", "Protectorate of South Arabia",
  "Qing China", "Republic of China (Mainland)", "Republic of German-Austria",
  "Republic of Korea (Provisional Government)", "Republic of the South Moluccas", "Republic of Vietnam",
  "Rhodesia", "Ruanda-Urundi", "Russian Empire", "Russian Republic",
  "Russian Soviet Federative Socialist Republic", "Saar Protectorate", "Saar Territory",
  "Sarawak (Raj of Sarawak)", "Saxe-Coburg and Gotha", "Serbia and Montenegro", "Siam", "Sikkim",
  "South African Republic (Transvaal)", "South Kasai", "South Vietnam", "South West Africa", "South Yemen",
  "Southern Rhodesia", "Soviet Union", "Spanish Guinea", "Spanish Morocco", "Spanish Sahara", "State of Aden",
  "State of Aleppo", "State of Damascus", "State of Slovenes, Croats and Serbs", "State of Vietnam", "Straits Settlements", "Sultanate of Muscat and Oman",
  "Sultanate of Egypt", "Sultanate of Zanzibar", "Swaziland", "Sweden–Norway", "Tajik SSR", "Tanganyika", "Tannu Tuva", "Tibet", "Togoland",
  "Transcaucasian Democratic Federative Republic", "Transcaucasian Socialist Federative Soviet Republic", "Transkei", "Transvaal Colony", "Trucial States", "Turkmen SSR",
  "Trust Territory of the Pacific Islands", "Ukrainian People's Republic", "Ukrainian SSR", "Union of South Africa",
  "United Arab Republic", "United Arab States", "United Kingdom of Great Britain and Ireland", "United Republic of Tanganyika and Zanzibar",
  "Upper Volta", "Uzbek SSR", "Venda", "Vichy France", "Weimar Republic", "West Berlin", "West Germany", "West New Guinea",
  "West Indies Federation", "Western Samoa", "Yemen Arab Republic", "Yugoslavia", "Zaire", "Zanzibar", "Zimbabwe Rhodesia",
];

export const HISTORICAL_BIRTH_COUNTRIES = [...new Set(formerBirthCountries)].sort(alphabetical);

const historicalBirthCountryNames = new Set(HISTORICAL_BIRTH_COUNTRIES);

export const BIRTH_COUNTRIES = [...new Set([...COUNTRIES, ...additionalBirthCountries])]
  .filter((country) => !historicalBirthCountryNames.has(country))
  .sort(alphabetical);

export function isHistoricalBirthCountry(country: string): boolean {
  return historicalBirthCountryNames.has(country.trim());
}

export function getCountryForPlaceSearch(country: string): string {
  return isHistoricalBirthCountry(country) ? "" : country.trim();
}
