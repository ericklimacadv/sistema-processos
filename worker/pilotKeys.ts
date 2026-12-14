// Public signing keys obtained over HTTPS from the configured Access team's
// official /cdn-cgi/access/certs endpoint on 2026-12-12. Synthetic pilot only.
// Short-lived emergency fallback for a failed network request, never production.
const issuer='https://shy-bonus-5848.cloudflareaccess.com';
const expires=Date.parse('2026-12-13T18:30:00Z');
const keys=[
{kid:"5ff359d70b908888e670fecf96a1602ea96c03cfb1c1538b76fa8af2836dd156",kty:"RSA",alg:"RS256",use:"sig",e:"AQAB",n:"ozJBfcPM6WL_osQzOknojfOFuuvmGDeoLIVF2WbHP931PiuWPleWG8Ucas8yetXOaAVfFLI-gxiYjbJxV0wmxzBhbFH2KE6P6BMXqLs5OgAza4hQzAoBpItcfPj-LRg4FQSmQEEp4N9dGB_jEHPG3yO1FocpOF5xO6OAamAZ4cjHT46Sp9l5kUP8AaEIh1A-LEQFT3NTNV1FdGtVDJFFbycSxYRu_el4hI0gJgWnm-mw9rnsU-HyUDf6BM--PN9dDEzYzDZRv_wA7YWGqBkLA0DG-DihOpxXYFyN1EUIItLBgYbUKlt6Q1RhFxhGnauuEHr4gQejezEvL4DsiBCK6Q"},
{kid:"a547c2b4f9262364243123a0e4c01cf9b69668af2e4e07a83c3847142901d193",kty:"RSA",alg:"RS256",use:"sig",e:"AQAB",n:"qvhQGplS1tivU1oP0EmEPKMKLNzX3xTLhaijqHpHRMD_PF730ptN9ZBBe1u4rA-NdRK6BM_l5CPg-cffrbI3YMjEJzwgddrXknlHNZ-IT7O5cC4n-UDHrULeK_1CSKk72rGzDCIYt9rmtqHS4fgpcUwGdnFBuof5uaFyxp7mAZasxLf-Au1RCDi8SinK_3yyXNMPvGwUaqiCuwU_lTxdOQ1Oh7_ffF9QsSO5vHhRCH5GWWAbpaZ5cKsbIlRbqhkt09uYSDs2n5a6OnQm7GOQF1J226qpdXsd2vR8TFlAW2TOcVTh9VSRGq6Q3GAknIOp_ui01OFlLG9taJRnuX-Rxw"}
];
export function fallbackPilotKeys(team:string,now:number){return team===issuer&&now<expires?keys:undefined}
