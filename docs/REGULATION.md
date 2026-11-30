# Regulation and data note

Our reading, not legal advice. Checked against primary sources on 30 Nov 2026. A lawyer or CDSCO should confirm before any clinical claim or launch.

## What Acuity is
- A voice-first eye check for families: tumbling E or Sloan letters at 3 m, reading vision, pinhole retest, safety questions.
- It gives a traffic light and advice ("see an eye doctor within a month", "today" for urgent symptoms).
- It is a screening and referral aid. It does not diagnose, prescribe or treat. The app says "Screening only. Not a prescription."

## CDSCO (medical device software)
- The document is "Guidance Document on Medical Device Software", CDSCO Medical Devices & IVD Division, Doc No. CDSCO/MD/GD/MDSW/01/2026. The PDF metadata shows 21 Jul 2026. Press reports call it the final version of the 21 Oct 2025 draft (not verified by us).
- It covers software that meets the "medical device" definition in the Medical Devices Rules 2017. It says it is for public awareness, not legal use (Notice, Sec 2.0).
- General wellness software is outside it. But software that reports values "for medical or clinical purposes, including screening" is NOT general wellness (Sec 5.2). Acuity screens for eye disease, so we assume it is in scope.
- Class comes from intended use (Sec 7.1, Table 2). Standalone software is rated by the significance of its information (treatment or diagnosis, drive clinical management, inform clinical management) against the situation (critical, serious, non-serious).
- "Drive clinical management" includes "to triage or identify early signs of a disease" (Sec 7.1). Our traffic light and referral advice fit this row. "Diagnose/screen/detect" falls in the top row.
- Table 2: "treatment or diagnosis" gives B, C or D. "Drive clinical management" gives A, B or C. A non-clinical user in a "serious" situation may be treated as "critical" (Table 2 note). Families are non-clinical users.
- Our reading: Class B at best, more likely C if CDSCO treats eye disease as serious and users as unsupported. Class D is unlikely but we cannot rule it out. Only CDSCO fixes the class (Sec 7.1). The class could be confirmed on the CDSCO MD Online portal.
- Class A and B are licensed by the State authority. Class C and D go to the Central authority (Table 5). Class A is exempt from licensing only if non-sterile and non-measuring. Acuity measures, so do not assume that exemption.
- Needed for any licence: a quality system (ISO 13485), risk management (ISO 14971), software lifecycle (IEC 62304), cybersecurity, a clinical evidence file. Performance evidence from outside India may need validation in Indian populations (Sec 12.4).
- Round 3: [VALIDATION-PLAN.md](VALIDATION-PLAN.md) is the start of that evidence. 30-50 people at one clinic, Bland-Altman against a clinic chart, refer sensitivity at least 85%, zero severe false passes. A formal clinical investigation needs CDSCO permission (Sec 12.2), which is more than this plan.
- What we do now: say "screening only", never claim diagnosis, tell users to see an eye doctor, state the intended use in plain words, and do not sell or distribute it as a medical device. Ask CDSCO or a regulatory adviser before any paid or public launch.
- The rival's "July 2026 guidance" is real. This is the same document. We did not confirm what class any rival holds.

## Data (checked in the code)
- Results, names and ages are stored on the phone only (localStorage, `web/src/store.ts`). The server has no database and writes no files (`server/index.js`).
- Sharing is by the user. A family link holds name, age, eye results and flags in the URL #fragment (`web/src/report.ts`). Browsers do not send the fragment to a server. Once the user sends the link on WhatsApp, WhatsApp and the receiver have it. The calendar reminder carries no health detail.
- Optional server speech-to-text: short clips (max 1 MB, 15 s timeout) go to `/api/stt`, then to Sarvam `speech-to-text` (`server/sarvam.js`). The clip is held in memory for that request and not saved by our code. The server logs only the error message on failure.
- Server memory keeps request timestamps per IP for one hour, to rate-limit, and a daily count. A restart clears both (`server/guard.js`). Our host (Vercel) may keep its own request logs. Not checked.
- Sarvam's own retention of audio is not verified. Treat it as unknown until read.
- Without a key, voice uses the browser recogniser. In Chrome that runs on Google's servers (also in `docs/SAFETY.md`).
- A recorded voice is plausibly personal data. Names and ages are personal data once they reach us. At present only the voice clip reaches a server we run.

## DPDP Act 2023 and Rules 2025 (our reading)
- The Rules were notified 13 Nov 2025 as G.S.R. 846(E). Rule 4 starts one year later. Rules 3 and 5 to 16 start 18 months after publication (about 13 May 2027). So consent rules are not yet in force today (Rule 1).
- The Act applies to digital personal data processed in India (Sec 3). It does not apply to data an individual processes for personal or domestic purposes (Sec 3(c)(i)). Data kept only on the user's own phone, with no copy to us, fits that.
- A Data Fiduciary needs consent that is "free, specific, informed" (Sec 6), with a plain notice (Rule 3) that can be withdrawn as easily as given.
- Children are under 18 (Sec 2(f)). Before processing a child's data, the fiduciary must get verifiable parental consent (Sec 9(1), Rule 10), and must not track, monitor behaviour or target ads at children (Sec 9(3)). Rule 10 uses ID and age details held by the fiduciary, given voluntarily, or a virtual token from an authorised entity. Exemptions exist for health services by clinical establishments and professionals (Fourth Schedule). Acuity is not one, so we should not rely on that.
- If we ran a server that stored results or accounts, Acuity would be a Data Fiduciary and would need notice, parental consent for under 18s, security, breach notice and deletion on request.
- What we do now: no accounts, no tracking, no ads, no server storage of results, voice clips not saved, local data deletable by the user. Before launch to children: add a plain privacy notice, confirm Sarvam and host retention, and design parental consent for any server feature.

## Sources
- [read] CDSCO, Guidance Document on Medical Device Software, CDSCO/MD/GD/MDSW/01/2026: https://www.cdsco.gov.in/opencms/export/sites/CDSCO_WEB/Pdf-documents/Guidance-document-on-Medical-Device-Software-under-MDR-2017.pdf
- [not read] CDSCO draft, 21 Oct 2025: https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadPublic_NoticesFiles/Draft%20guidance%20document%20on%20Medical%20Device%20Software%2021%2010%202025.pdf
- [not reached] Medical Devices Rules 2017, First Schedule (known only as cited by the guidance, Sec 7.1): https://cdsco.gov.in
- [read] DPDP Rules 2025, G.S.R. 846(E), 13 Nov 2025 (MeitY copy): https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
- [read] DPDP Act 2023 (Gazette, 11 Aug 2023): https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf
- [read] PIB note on DPDP Rules, 17 Nov 2025: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- [not reached] Sarvam data retention policy: https://www.sarvam.ai
- Code: `server/index.js`, `server/sarvam.js`, `server/guard.js`, `web/src/report.ts`, `web/src/store.ts` [read]
