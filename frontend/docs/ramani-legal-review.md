# Ramani legal review pack (draft)

**Status: draft for review.** Nothing here is legal advice, and nothing here claims what the law requires. The texts are what the app shows today, or wording proposed for review. The questions at the end are for a Tanzanian lawyer and for AQRB (Architects and Quantity Surveyors Registration Board). Some also concern ERB (Engineers Registration Board), COSOTA/COSOZA and the planning authorities.

Ramani is off in production (`PLANS_ENABLED`, `NEXT_PUBLIC_PLANS_ENABLED`). It should stay off for the public until the answers below are in and the texts are approved.

Source of the app texts: `frontend/src/lib/plans/copy.ts` (`LEGAL`, `READINESS`, `LICENSES`, `PERMIT_STEPS`) and the declarations in `frontend/src/app/plans/new/PlanWizard.tsx`.

## 1. The five legal texts shown in the app (verbatim)

They appear on every plan page, in the seller wizard and in the request flow.

**1. Permit (`LEGAL.permit`)**
- SW: Ramani hii si kibali cha ujenzi. Kibali hutolewa na mamlaka ya mipango (Bara: halmashauri; Zanzibar: Development Control Unit).
- EN: This plan is not a building permit. Permits are issued by the planning authority (Mainland: the local council; Zanzibar: the Development Control Unit).

**2. Signatures (`LEGAL.signatures`)**
- SW: Michoro ya kibali (Bara) inahitaji saini na muhuri wa wataalamu waliosajiliwa (mbunifu, mhandisi wa miundo) na ramani ya upimaji ya mpima aliyesajiliwa. Stone Town ina miongozo yake.
- EN: Permit drawings (Mainland) need the signature and stamp of registered professionals (architect, structural engineer) and a survey plan from a registered surveyor. Stone Town has its own guidelines.

**3. Estimate (`LEGAL.estimate`)**
- SW: Makadirio ya gharama ni ya kukisia; bei za vifaa na ufundi hubadilika.
- EN: Cost estimates are a guess; material and labour prices change.

**4. Copyright (`LEGAL.copyright`)**
- SW: Ramani zinalindwa na hakimiliki. Leseni uliyonunua inaonyesha unachoruhusiwa. Huwezi kuziuza tena.
- EN: Plans are protected by copyright. Your licence says what you may do. You cannot resell them.

**5. General (`LEGAL.general`)**
- SW: Hii ni taarifa ya jumla, si ushauri wa kisheria.
- EN: This is general information, not legal advice.

**Related labels (also verbatim).**
- Concept label: "Ramani ya wazo, haijasainiwa kwa kibali" / "Concept plan, not signed for a permit".
- Estimate label: "Makadirio (estimate), si nukuu ya bei" / "Estimate (makadirio), not a quotation".
- Setbacks: "Umbali wa kawaida tu. Thibitisha na mamlaka ya mipango." / "Typical distances only. Confirm with the planning authority."
- Readiness levels:

  | Level | Label (SW / EN) | Note (SW / EN) |
  |---|---|---|
  | concept | Wazo / Concept | the concept label above |
  | developed_design | Muundo kamili / Developed design | Michoro ya kina, bado haijasainiwa / Detailed drawings, not yet signed |
  | permit_set_signed | Seti ya kibali (imesainiwa) / Signed permit set | Imesainiwa na wataalamu waliosajiliwa / Signed by registered professionals |
  | construction_set | Seti ya ujenzi / Construction set | Michoro kamili ya ujenzi / Full construction drawings |

**Seller declarations.** A seller must accept all four before publishing.
1. Mimi ni mbunifu wa ramani hii au nina haki ya kuiuza. / I am the author of this design or hold the rights to sell it.
2. Ramani hii haijanakiliwa kutoka kwa mbunifu mwingine. / This design is not copied from another designer.
3. Sampuli hazina kazi ya mtu mwingine yenye hakimiliki. / The previews contain no third-party copyrighted material.
4. Ninakubali: leseni haziwezi kuhamishwa, ramani haziwezi kuuzwa tena, na mimi ninabaki na hakimiliki. / I agree: licences are non-transferable, plans cannot be resold, and I keep the copyright.

There is also an optional field: Namba ya COSOTA/COSOZA (si lazima) / COSOTA/COSOZA number (optional).

## 2. Draft licence wording per type (for review)

Today the app shows only the short notes in `LICENSES`:
- single_build: "Jenga nyumba moja kwa ramani hii." / "Build one house from this plan."
- unlimited_build: "Jenga mara nyingi kadri unavyotaka." / "Build as many times as you like."
- study_set: "Kwa kusoma na kupanga tu, si kwa ujenzi." / "For study and planning only, not for building."

Nothing is sold through the app yet: Phase B (payments and licence certificates) is not built. The drafts below are a starting point for the lawyer, not final text.

**Common terms (all types), draft.**
- The designer keeps the copyright. The buyer gets a licence, not ownership.
- The licence is personal to the buyer named on the certificate and cannot be transferred, resold, shared or published.
- The buyer may print the files and give copies to their own builder, engineer, surveyor and the planning authority, only for the licensed use.
- Changes to the plan for the licensed build are allowed. Selling or publishing the changed plan is not.
- A concept or developed design is not a permit set. Using it to build needs registered professionals and a permit.
- The marketplace (Jengo) is not a party to the design. Questions about the design go to the designer.

**Single build (Ujenzi mmoja), draft.**
- SW: "Leseni hii inakuruhusu kujenga nyumba moja tu, kwenye kiwanja kimoja, kwa kutumia ramani hii. Kwa nyumba ya pili unahitaji leseni nyingine."
- EN: "This licence lets you build one house only, on one plot, from this plan. A second house needs another licence."

**Unlimited builds (Ujenzi bila kikomo), draft.**
- SW: "Leseni hii inakuruhusu kujenga nyumba nyingi kwa ramani hii, kwa ajili yako au wateja wako, lakini si kuuza au kusambaza ramani yenyewe."
- EN: "This licence lets you build this plan many times, for yourself or your clients, but not sell or share the plan itself."

**Study set (Seti ya kujifunza), draft.**
- SW: "Seti hii ni kwa kusoma, kulinganisha na kupanga tu. Hairuhusu ujenzi wala kuwasilisha kwa kibali."
- EN: "This set is for study, comparison and planning only. It does not allow building or permit submission."

## 3. Takedown procedure (as built, for review)

1. **Who.** Anyone, signed in or not, can open `/plans/takedown`.
2. **The notice.** They give:
   - their name;
   - a contact;
   - a description of the original work;
   - the link or code of the plan.

   They must also confirm two statements: they act in good faith, and the information is accurate. The form is rate limited: 5 notices a day per account and 10 per IP.
3. **Queue.** The notice becomes a `copyright` report with the source "takedown" in the admin queue (`/admin/plans`, Reports tab).
4. **Decision.** An admin chooses one of three actions and must write a note:
   - dismiss;
   - pause the plan (hidden from buyers; an admin can publish it again later);
   - remove the plan.

   Every decision is written to the audit log.
5. **Reports inside the app.** Signed-in users can also report:
   - a plan or a designer: copyright, copied design, misleading registration, scam, other;
   - a person in a plan chat: harassment, scam, spam, other.
6. **Not built yet.**
   - telling the seller and letting them answer (a counter-notice);
   - telling the claimant the outcome;
   - set response times;
   - a repeat-infringer rule.

   The questions in section 6 ask what these should be.

## 4. Who may sign permit sets (as built)

**Rules in the app.**
- A seller can list a plan above "concept" (developed design, signed permit set or construction set) only if their registration is verified and not expired.
- For "signed permit set" and "construction set", publishing also requires:
  - the architect's name;
  - the architect's AQRB registration number and the date it is valid until (not in the past);
  - the structural engineer's name and ERB registration number.
- A surveyor's name and registration are optional fields.
- The app records these as the seller states them. It does not check them against the AQRB or ERB registers.

**Who can sell.** Anyone signed in can post a plan. The app no longer invites anyone to create a designer profile; existing profiles stay. Custom requests are open to anyone with at least one published plan. Seller types: registered architect, design firm, draftsman, engineer, quantity surveyor, plan owner.

**Readiness rules (conservative default, pending this review).** One config, `PLAN_READINESS_RULES`:
- Concept plans: no registration. Labelled "Ramani ya wazo, haijasainiwa kwa kibali".
- Developed designs: the seller must declare a registration (body, number, expiry). Until an admin verifies it the plan shows "Usajili haujahakikiwa".
- Permit-ready (signed) and construction sets: an admin-verified registration, plus the signing architect's AQRB and engineer's ERB numbers on the plan.

Questions: is a declared, unverified registration enough for developed designs? Should a plan owner who is not a professional be allowed to resell a design they commissioned (this needs the designer's copyright release)?

## 5. Registration verification workflow (as built)

1. **The designer submits:**
   - the body: AQRB, ERB, or "other" with a name;
   - the registration number;
   - the name on the certificate;
   - the expiry date;
   - a copy of the certificate (PDF or photo; at most 5 submissions a day).
2. **Storage.** The copy is stored in a **private** bucket:
   - photos are re-encoded, which removes EXIF/GPS;
   - PDFs are checked for active content;
   - the file is scanned for malware. Until the scan passes, admins see "Faili inakaguliwa" and cannot open the file.
3. **Review.** An admin opens the copy through a 5-minute signed link (logged) and compares it with the body's register. That comparison is a manual step outside the app.
4. **Decision.** The admin approves or rejects, with a note. The decision and the note go to the audit log.
5. **Badge.** A verified registration shows the "Imehakikiwa / Verified" badge. On the expiry date the state becomes "expired" by itself, and the seller loses access to the higher readiness levels until they renew.

## 6. Questions for the lawyer and AQRB

### A. Unregistered draftsmen selling concepts
1. May a person who is not registered with AQRB sell house plan concepts to the public in Tanzania? Does it matter whether they are called "ramani", "design" or "drawings"?
2. Is the label "Ramani ya wazo, haijasainiwa kwa kibali / Concept plan, not signed for a permit" enough to make clear it is not professional architectural service? Should different wording be used?
3. May unregistered sellers offer the services "custom plans", "plan adaptation to plot", "permit processing" and "site supervision" as listed? Which of these, if any, are reserved for registered professionals?
4. Does the marketplace have any duty to check that a seller is not presenting themselves as an architect (the title "mbunifu majengo")?

### B. Readiness wording
5. Are the four readiness levels (concept, developed design, signed permit set, construction set) and their Swahili labels accurate and not misleading?
6. Is it correct to say that permit drawings on the Mainland need the signature and stamp of a registered architect and structural engineer, and a survey plan from a registered surveyor? Are any thresholds missing, such as building size or number of floors?
7. Should the app check AQRB/ERB numbers against an official register? Is there a public register or an API, and may it be used this way?
8. Does a "signed permit set" bought online remain valid for a different plot, or does a signature cover one site only? How should the app say this?

### C. Copyright and licences for digital sales
9. Are house plans protected as works under the Copyright and Neighbouring Rights Act (Mainland), and under the Zanzibar copyright law? Does registration with COSOTA/COSOZA matter for enforcement?
10. Are the draft licences in section 2 enforceable as written? What must the buyer accept, and when (click-through before payment)?
11. Is the seller declaration ("I am the author or hold the rights") enough to protect the marketplace? Should sellers grant Jengo a licence to show previews, and in what words?
12. May the platform watermark previews and keep copies of deliverables to deliver them again?

### D. Marketplace liability and takedown
13. What is the marketplace's liability if:
   - a plan is copied;
   - a building built from a listed plan fails;
   - a seller misstates their registration?
14. What should the takedown procedure include so it is fair and defensible? For example: notice to the seller, a counter-notice, time limits, and a repeat-infringer policy.
15. Is the disclaimer "This is general information, not legal advice" enough, and where must it appear?
16. Is the in-app warning about paying outside a clear agreement adequate, given that Phase A has no payments in the app?

### E. Mainland and Zanzibar
17. Is it accurate to name the Development Control Unit (DCU) as the permit authority in Zanzibar? Which bodies handle Pemba, and the Stone Town Conservation and Development Authority (STCDA) for Stone Town?
18. Do Zanzibar rules on who may sign drawings differ from the Mainland ones? Is AQRB/ERB registration recognised in Zanzibar, or is a separate registration needed?
19. Should the app show different texts by region (the regions list includes Unguja and Pemba)?

### F. Consumer protection and refunds
20. Under the Fair Competition Act and consumer protection rules, what must be shown before a digital plan is sold (price, what is included, licence, refund rules)?
21. Is "Makadirio (estimate), si nukuu ya bei" enough so the cost range is not taken as a quote?
22. What refund wording is fair and lawful for digital files that can be copied once downloaded? For example: refunds before first download only, or when the files do not match the listing.
23. What wording is needed for "within an hour / within a day" response badges so they are not taken as a promise?

### G. Personal data in requests and uploads
24. Under the Personal Data Protection Act 2022, what notice and consent are needed when:
   - a buyer shares plot size, region, budget and photos or sketches of their plot;
   - sellers can see the brief? Any seller with at least one published plan sees the brief (region, plot size, bedrooms, floors, budget, style notes, timeline). Plot photos and sketches open only for the requester, admins, a seller the requester invited, and the seller whose quote the requester accepted.
25. Plot photos may show the location of a home. The app removes GPS data from photos, but a photo can still show the place. What extra notice or limits are needed?
26. Registration documents are stored privately and opened only by admins through short-lived, logged links. Is a retention period required, and how long should it be?
27. May files be sent to a third-party malware scanner, possibly outside Tanzania, for checking? What contract or notice is needed?
28. Is registration with the Personal Data Protection Commission needed for this processing? Who is the controller: Jengo, the designer, or both?
29. What should happen to chats, requests and attachments when a user deletes their account or a request is closed?
