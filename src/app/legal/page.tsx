import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Cookie, FileText, Mail, MapPin, ShieldCheck, Scale, User } from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';

export const metadata: Metadata = {
  title: 'Legal, Privacy & Terms — DriveDeck',
  description:
    'Operator notice, GDPR Privacy Policy, Terms of Service, consumer rights, and Cookie Policy for DriveDeck in Latvia and the European Union.',
};

const LAST_UPDATED = '20 December 2026';

export default function LegalPage() {
  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F4F5F7]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0B0D11]/90 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="shrink-0" aria-label="DriveDeck home">
            <BrandMark />
          </Link>
          <Link
            href="/"
            className="min-h-[38px] px-3.5 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to DriveDeck</span>
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-12 pb-24">
        {/* Title & Quick Jump Navigation */}
        <section className="space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-wider text-amber-400">
              Last updated: {LAST_UPDATED}
            </p>
            <h1 className="font-[var(--font-display)] text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F5F7]">
              Legal Notice, Privacy Policy &amp; Terms
            </h1>
            <p className="text-sm sm:text-base text-[#A1A8B3] leading-relaxed max-w-2xl">
              Clear, plain-language legal information for DriveDeck covering EU GDPR (Regulation
              2016/679), European consumer rights, ePrivacy rules, and applicable laws of the
              Republic of Latvia.
            </p>
          </div>

          <nav
            aria-label="Legal sections"
            className="flex flex-wrap gap-2.5 pt-1 text-xs font-medium"
          >
            <a
              href="#notice"
              className="min-h-[36px] px-3.5 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-[#D6DAE2] inline-flex items-center gap-1.5 transition-colors"
            >
              <User className="w-3.5 h-3.5 text-amber-400" />
              <span>Operator Notice</span>
            </a>
            <a
              href="#privacy"
              className="min-h-[36px] px-3.5 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-[#D6DAE2] inline-flex items-center gap-1.5 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-sky-300" />
              <span>Privacy Policy (GDPR)</span>
            </a>
            <a
              href="#terms"
              className="min-h-[36px] px-3.5 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-[#D6DAE2] inline-flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              <span>Terms &amp; Subscriptions</span>
            </a>
            <a
              href="#cookies"
              className="min-h-[36px] px-3.5 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-[#D6DAE2] inline-flex items-center gap-1.5 transition-colors"
            >
              <Cookie className="w-3.5 h-3.5 text-sky-300" />
              <span>Cookies &amp; Storage</span>
            </a>
          </nav>
        </section>

        {/* 1. Operator Notice */}
        <section
          id="notice"
          className="scroll-mt-24 rounded-2xl bg-[#14171D] border border-white/[0.08] p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-[#F4F5F7]">
              1. Legal Notice &amp; Operator Details
            </h2>
          </div>

          <p className="text-sm text-[#A1A8B3] leading-relaxed">
            In accordance with the Latvian <em>Informācijas sabiedrības pakalpojumu likums</em>{' '}
            (Law on Information Society Services) and EU transparency rules, DriveDeck is owned and
            operated by a <strong className="text-[#F4F5F7]">single private individual</strong>,
            not a registered company or limited-liability entity:
          </p>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-[#0B0D11] border border-white/[0.07] p-5 text-sm">
            <div className="space-y-1">
              <dt className="text-xs uppercase tracking-wider text-[#7F8796]">Operator / Data Controller</dt>
              <dd className="font-semibold text-[#F4F5F7]">Kristiāns Mūrmanis</dd>
              <dd className="text-xs text-[#A1A8B3]">Natural person (private individual, not a company)</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs uppercase tracking-wider text-[#7F8796] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400" />
                <span>Postal Address</span>
              </dt>
              <dd className="font-medium text-[#F4F5F7]">Dižozolu iela 9, Rīga, Latvija</dd>
            </div>
            <div className="space-y-1 sm:col-span-2 pt-2 border-t border-white/[0.06]">
              <dt className="text-xs uppercase tracking-wider text-[#7F8796] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-amber-400" />
                <span>Contact Email (Support, Privacy &amp; Legal)</span>
              </dt>
              <dd>
                <a
                  href="mailto:kristians.murmanis.km7@gmail.com"
                  className="font-medium text-sky-300 hover:text-sky-200 underline underline-offset-4"
                >
                  kristians.murmanis.km7@gmail.com
                </a>
              </dd>
            </div>
          </dl>

          <p className="text-xs text-[#A1A8B3] leading-relaxed">
            For any questions regarding this service, your personal data, billing, or legal notices,
            please contact the operator by email above. Replies are normally sent within 3 business
            days and always within statutory GDPR deadlines (maximum 1 month).
          </p>
        </section>

        {/* 2. Privacy Policy (GDPR) */}
        <section
          id="privacy"
          className="scroll-mt-24 space-y-6 border-t border-white/[0.08] pt-10"
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-sky-300 shrink-0" />
            <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-[#F4F5F7]">
              2. Privacy Policy (GDPR &amp; Latvian Data Law)
            </h2>
          </div>

          <p className="text-sm text-[#A1A8B3] leading-relaxed">
            DriveDeck processes personal data in compliance with the{' '}
            <strong className="text-[#F4F5F7]">
              General Data Protection Regulation (EU) 2016/679 (GDPR)
            </strong>{' '}
            and Latvia&apos;s{' '}
            <strong className="text-[#F4F5F7]">
              <em>Fizisko personu datu apstrādes likums</em>
            </strong>{' '}
            (Personal Data Processing Law). The data controller is{' '}
            <strong className="text-[#F4F5F7]">Kristiāns Mūrmanis</strong>, Dižozolu iela 9, Rīga,
            Latvija.
          </p>

          <div className="space-y-3">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              2.1 Data We Collect, Purposes &amp; Lawful Bases
            </h3>
            <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#14171D]">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-[#7F8796]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold">Examples</th>
                    <th className="py-3 px-4 font-semibold">Lawful Basis (GDPR Art. 6)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-[#C8CDD7]">
                  <tr>
                    <td className="py-3 px-4 font-medium text-[#F4F5F7]">Account &amp; Sign-In</td>
                    <td className="py-3 px-4">
                      Name, email address, verification status, optional profile image, hashed
                      password or OAuth account ID, passkey public-key credential metadata.
                    </td>
                    <td className="py-3 px-4">Art. 6(1)(b) Contract performance</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium text-[#F4F5F7]">Shared Groups &amp; Votes</td>
                    <td className="py-3 px-4">
                      Groups you create or join, invite codes used, car links you add, your Pass /
                      Like / Want votes, saved searches and filters in All cars.
                    </td>
                    <td className="py-3 px-4">Art. 6(1)(b) Contract performance</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium text-[#F4F5F7]">Subscriptions &amp; Billing</td>
                    <td className="py-3 px-4">
                      Plan tier (Free, Plus, Ultimate), subscription status, renewal date, Polar
                      customer &amp; subscription IDs. Payment card details are processed exclusively
                      by Polar.sh and never stored by DriveDeck.
                    </td>
                    <td className="py-3 px-4">
                      Art. 6(1)(b) Contract; Art. 6(1)(c) Legal/tax obligations
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium text-[#F4F5F7]">Security &amp; Sessions</td>
                    <td className="py-3 px-4">
                      Session cookies, IP address, and browser user agent stored with active login
                      sessions to prevent fraud and abuse.
                    </td>
                    <td className="py-3 px-4">Art. 6(1)(f) Legitimate interest (security)</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium text-[#F4F5F7]">Optional Usage Analytics</td>
                    <td className="py-3 px-4">
                      Anonymous feature usage events (e.g., page views, plan clicks) via Google
                      Analytics 4 — only when you explicitly click Accept.
                    </td>
                    <td className="py-3 px-4">Art. 6(1)(a) Explicit consent (revocable anytime)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2.5 text-sm text-[#A1A8B3] leading-relaxed">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              2.2 Recipients &amp; Service Providers (Sub-Processors)
            </h3>
            <p>
              DriveDeck never sells your personal data. Only the service providers strictly needed
              to run the app may process data on our behalf under data-processing terms:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#C8CDD7]">
              <li>
                <strong className="text-[#F4F5F7]">Polar.sh</strong> — Merchant of Record handling
                Plus and Ultimate subscription checkouts, VAT, invoices, and billing management.
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Google (OAuth &amp; optional Gemini / GA4)</strong>{' '}
                — Only if you choose Sign in with Google, add a single car link whose details are
                read automatically, or explicitly accept optional usage analytics (GA4).
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Meta (Facebook OAuth)</strong> — Only if you
                choose to sign in with Facebook.
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Email delivery (SMTP) &amp; hosting provider</strong>{' '}
                — Delivering account verification or password reset emails and hosting the database
                and web server.
              </li>
            </ul>
            <p>
              Where a provider operates outside the European Economic Area (such as the United
              States), transfers rely on valid EU safeguards including the{' '}
              <strong className="text-[#F4F5F7]">EU–U.S. Data Privacy Framework</strong> or{' '}
              <strong className="text-[#F4F5F7]">European Commission Standard Contractual Clauses (SCCs)</strong>.
            </p>
          </div>

          <div className="space-y-2.5 text-sm text-[#A1A8B3] leading-relaxed">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              2.3 Retention Periods
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-[#C8CDD7]">
              <li>
                <strong className="text-[#F4F5F7]">Account, groups, votes &amp; saved filters:</strong>{' '}
                Kept while your account remains active. Permanently deleted immediately when you use{' '}
                <em>Delete my account</em> in your Profile or request erasure by email.
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Expired login sessions &amp; verification links:</strong>{' '}
                Automatically removed after expiry.
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Invoices &amp; tax records:</strong> Retained by
                Polar.sh and as required by applicable EU/Latvian accounting laws (typically 5–10
                years).
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Analytics data (if consented):</strong> Stored by
                Google Analytics according to its configured retention period; stops immediately if
                you disable analytics in your Profile.
              </li>
            </ul>
          </div>

          <div className="space-y-3 text-sm text-[#A1A8B3] leading-relaxed">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              2.4 Your Rights Under GDPR (Articles 15–22)
            </h3>
            <p>You have the right to:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#C8CDD7]">
              <li>
                <strong className="text-[#F4F5F7]">Access &amp; Data Portability (Arts. 15 &amp; 20):</strong>{' '}
                Download a complete JSON copy of your personal data anytime directly from{' '}
                <em>Profile → Privacy, data &amp; legal → Download my data</em>.
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Rectification (Art. 16):</strong> Correct
                inaccurate profile details by contacting us.
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Erasure (Art. 17):</strong> Permanently delete
                your account and associated data directly from{' '}
                <em>Profile → Privacy, data &amp; legal → Delete my account</em>.
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Restriction &amp; Objection (Arts. 18 &amp; 21):</strong>{' '}
                Ask us to restrict or stop processing where applicable.
              </li>
              <li>
                <strong className="text-[#F4F5F7]">Withdraw Consent (Art. 7(3)):</strong> Turn
                optional usage analytics off anytime in your Profile without affecting your access to
                DriveDeck.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-sky-400/20 bg-sky-500/[0.06] p-5 text-sm text-[#C8CDD7] space-y-1.5">
            <p className="font-semibold text-[#F4F5F7]">
              Right to Lodge a Complaint (Latvia Supervisory Authority)
            </p>
            <p>
              If you believe your data protection rights have been violated, please contact us first
              at{' '}
              <a
                href="mailto:kristians.murmanis.km7@gmail.com"
                className="text-sky-300 hover:text-sky-200 underline underline-offset-4"
              >
                kristians.murmanis.km7@gmail.com
              </a>
              . You also have the right to file a complaint with Latvia&apos;s supervisory authority:
            </p>
            <p className="text-xs sm:text-sm text-[#F4F5F7] pt-1">
              <strong>Datu valsts inspekcija (Data State Inspectorate of Latvia)</strong> — Elijas
              iela 17, Rīga, LV-1050, Latvija ·{' '}
              <a
                href="https://www.dvi.gov.lv"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-300 hover:text-sky-200 underline underline-offset-4"
              >
                www.dvi.gov.lv
              </a>
            </p>
          </div>
        </section>

        {/* 3. Terms of Service & Subscriptions */}
        <section
          id="terms"
          className="scroll-mt-24 space-y-6 border-t border-white/[0.08] pt-10"
        >
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-[#F4F5F7]">
              3. Terms of Service &amp; Paid Subscriptions
            </h2>
          </div>

          <div className="space-y-2.5 text-sm text-[#A1A8B3] leading-relaxed">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              3.1 What DriveDeck Provides
            </h3>
            <p>
              DriveDeck is a digital decision workspace that helps individuals and small groups save,
              compare, and vote on car listings. Optional paid plans unlock the{' '}
              <strong className="text-[#F4F5F7]">All cars</strong> Latvia market feed and advanced
              search filters.
            </p>
            <p>
              <strong className="text-[#F4F5F7]">Independent information service:</strong> DriveDeck
              is not a car dealer, broker, auction house, or party to any vehicle sale. Prices,
              specifications, mileage, availability, and inspection dates shown for third-party
              listings come directly from external public sources and may change or contain errors.
              Always verify vehicle history, condition, and documents directly with the seller before
              making any purchase.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              3.2 Plans &amp; Pricing (Prices Include Applicable VAT)
            </h3>
            <p className="rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-4 py-3 text-xs sm:text-sm text-emerald-200 leading-relaxed">
              <strong className="text-emerald-100">Current status: Free access.</strong> Paid
              subscriptions and checkout are currently turned off — DriveDeck, including{' '}
              <strong className="text-white">All cars</strong> and all filters, is free to use with
              no charges. The plan terms below apply only if and when optional paid plans are
              enabled.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div className="rounded-xl bg-[#14171D] border border-white/[0.08] p-4 space-y-1">
                <div className="font-semibold text-[#F4F5F7]">Free</div>
                <div className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7] tabular-nums">
                  €0<span className="text-xs font-normal text-[#7F8796]"> / month</span>
                </div>
                <p className="text-xs text-[#A1A8B3] pt-1">
                  Private shared groups, car link sharing, and group voting.
                </p>
              </div>
              <div className="rounded-xl bg-[#14171D] border border-sky-400/25 p-4 space-y-1">
                <div className="font-semibold text-sky-300">Plus</div>
                <div className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7] tabular-nums">
                  €5<span className="text-xs font-normal text-[#7F8796]"> / month</span>
                </div>
                <p className="text-xs text-[#A1A8B3] pt-1">
                  Full access to the All cars Latvia deck, Liked list, pinned Want picks, and send to
                  group.
                </p>
              </div>
              <div className="rounded-xl bg-[#14171D] border border-amber-400/30 p-4 space-y-1">
                <div className="font-semibold text-amber-400">Ultimate</div>
                <div className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7] tabular-nums">
                  €12<span className="text-xs font-normal text-[#7F8796]"> / month</span>
                </div>
                <p className="text-xs text-[#A1A8B3] pt-1">
                  Everything in Plus, plus multi-metric filtering, saved searches, and sorting.
                </p>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-[#A1A8B3] leading-relaxed">
              Paid subscriptions are billed monthly and renew automatically until canceled. Payments,
              receipts, and applicable EU/Latvian VAT are processed by{' '}
              <strong className="text-[#F4F5F7]">Polar.sh</strong> acting as Merchant of Record. You
              can cancel or manage your subscription anytime from{' '}
              <em>Profile → Manage subscription</em>; after canceling, access stays active until the
              end of the current paid period.
            </p>
          </div>

          <div className="space-y-2.5 text-sm text-[#A1A8B3] leading-relaxed">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              3.3 14-Day EU Consumer Right of Withdrawal
            </h3>
            <p>
              Under the EU Consumer Rights Directive (2011/83/EU) and Latvia&apos;s{' '}
              <em>Patērētāju tiesību aizsardzības likums</em> (Consumer Rights Protection Law), EU
              consumers normally have <strong className="text-[#F4F5F7]">14 days</strong> from
              concluding a distance subscription contract to withdraw without giving any reason.
            </p>
            <p>
              Because Plus and Ultimate give immediate access to a digital service, if you
              explicitly request immediate access during checkout and acknowledge losing the full
              withdrawal right once delivery begins, a withdrawal may be adjusted proportionately for
              service already used or may not apply once fully delivered. To exercise your
              withdrawal right or request assistance with a refund within 14 days, simply email{' '}
              <a
                href="mailto:kristians.murmanis.km7@gmail.com"
                className="text-sky-300 hover:text-sky-200 underline underline-offset-4"
              >
                kristians.murmanis.km7@gmail.com
              </a>{' '}
              with the email address used for your account and your order reference.
            </p>
          </div>

          <div className="space-y-2.5 text-sm text-[#A1A8B3] leading-relaxed">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              3.4 Acceptable Use &amp; Account Termination
            </h3>
            <p>
              You agree not to misuse DriveDeck, attempt unauthorized access, automate excessive
              requests, redistribute paid catalog feeds, or upload unlawful content. We may suspend
              or close accounts that seriously breach these terms or endanger the service. You may
              stop using DriveDeck and delete your account at any time from your Profile page.
            </p>
          </div>

          <div className="space-y-2.5 text-sm text-[#A1A8B3] leading-relaxed">
            <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              3.5 Liability, Conformity &amp; Consumer Dispute Resolution
            </h3>
            <p>
              Nothing in these terms limits your mandatory statutory rights under EU Directive
              2019/770 (digital services conformity) or Latvian consumer law. To the extent permitted
              by law, DriveDeck is provided &quot;as is&quot; without warranties regarding third-party
              vehicle listings or uninterrupted availability.
            </p>
            <p>
              These terms are governed by the laws of the{' '}
              <strong className="text-[#F4F5F7]">Republic of Latvia</strong>, without prejudice to
              mandatory consumer protection laws of your EU country of residence. If a consumer
              dispute cannot be resolved directly by email, consumers in Latvia may contact:
            </p>
            <p className="rounded-xl border border-white/[0.08] bg-[#14171D] p-4 text-xs sm:text-sm text-[#F4F5F7]">
              <strong>
                Patērētāju tiesību aizsardzības centrs (Consumer Rights Protection Centre — PTAC)
              </strong>{' '}
              — Brīvības iela 55, Rīga, LV-1010, Latvija ·{' '}
              <a
                href="https://www.ptac.gov.lv"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-300 hover:text-sky-200 underline underline-offset-4"
              >
                www.ptac.gov.lv
              </a>
            </p>
          </div>
        </section>

        {/* 4. Cookies & Local Storage */}
        <section
          id="cookies"
          className="scroll-mt-24 space-y-6 border-t border-white/[0.08] pt-10"
        >
          <div className="flex items-center gap-2.5">
            <Cookie className="w-5 h-5 text-sky-300 shrink-0" />
            <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-[#F4F5F7]">
              4. Cookies &amp; Browser Local Storage
            </h2>
          </div>

          <p className="text-sm text-[#A1A8B3] leading-relaxed">
            In accordance with the EU ePrivacy Directive and Latvia&apos;s{' '}
            <em>Elektronisko sakaru likums</em> (Electronic Communications Law), strictly necessary
            cookies and local storage operate so you can sign in and use the app. Optional analytics
            remain turned <strong className="text-[#F4F5F7]">off by default</strong> until you give
            explicit consent.
          </p>

          <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#14171D]">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-[#7F8796]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Name / Key</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Purpose</th>
                  <th className="py-3 px-4 font-semibold">Consent Required</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-[#C8CDD7]">
                <tr>
                  <td className="py-3 px-4 font-mono text-xs text-[#F4F5F7]">
                    better-auth.session_token
                  </td>
                  <td className="py-3 px-4">HTTP-only Cookie</td>
                  <td className="py-3 px-4">Keeps you securely signed in across page loads.</td>
                  <td className="py-3 px-4 text-emerald-300">Strictly necessary</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono text-xs text-[#F4F5F7]">
                    drivedeck_active_group
                  </td>
                  <td className="py-3 px-4">Local storage</td>
                  <td className="py-3 px-4">Remembers the last group you had open.</td>
                  <td className="py-3 px-4 text-emerald-300">Strictly necessary</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono text-xs text-[#F4F5F7]">
                    drivedeck_lang / passkey lock
                  </td>
                  <td className="py-3 px-4">Local storage</td>
                  <td className="py-3 px-4">
                    Stores your chosen interface language and optional local passkey screen lock
                    state.
                  </td>
                  <td className="py-3 px-4 text-emerald-300">Strictly necessary</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono text-xs text-[#F4F5F7]">
                    drivedeck_theme_mode / country / accents / app_lock_enabled / all_cars_selected
                  </td>
                  <td className="py-3 px-4">Local storage</td>
                  <td className="py-3 px-4">
                    Stores appearance, region, passkey-lock, and last-destination preferences on this device.
                  </td>
                  <td className="py-3 px-4 text-emerald-300">Strictly necessary</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono text-xs text-[#F4F5F7]">
                    drivedeck_analytics_consent
                  </td>
                  <td className="py-3 px-4">Local storage</td>
                  <td className="py-3 px-4">
                    Remembers whether you accepted or declined optional usage analytics.
                  </td>
                  <td className="py-3 px-4 text-emerald-300">Strictly necessary</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono text-xs text-[#F4F5F7]">
                    _ga, _ga_* (Google Analytics 4)
                  </td>
                  <td className="py-3 px-4">Analytics Cookie</td>
                  <td className="py-3 px-4">
                    Measures anonymous app usage to improve features. Default state is denied until
                    you accept.
                  </td>
                  <td className="py-3 px-4 text-amber-300">Opt-in consent</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[#A1A8B3]">
            You can change your analytics preference anytime under{' '}
            <strong className="text-[#F4F5F7]">Profile → Usage analytics</strong>, or clear
            cookies and site data in your browser settings.
          </p>
        </section>

        {/* Disclaimer */}
        <footer className="border-t border-white/[0.08] pt-6 text-xs text-[#7F8796] leading-relaxed space-y-2">
          <p>
            This page is practical consumer and privacy documentation prepared for DriveDeck and
            does not constitute formal legal advice. Updates to this notice will be published on
            this page with a revised &quot;Last updated&quot; date.
          </p>
          <p>
            © {new Date().getFullYear()} DriveDeck · Operated by Kristiāns Mūrmanis · Dižozolu iela
            9, Rīga, Latvija
          </p>
        </footer>
      </main>
    </div>
  );
}
