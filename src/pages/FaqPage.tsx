import React from "react";
import LegalPage, { LegalSection, LegalText, LegalList, MailLink } from "@/components/LegalPage";
import { FAQ_ITEMS } from "@/content/faq.mjs";
import { tr } from "@/lib/i18n";

export { FAQ_ITEMS } from "@/content/faq.mjs";

const FaqPage: React.FC = () => (
  <LegalPage
      title={tr("Frequently Asked Questions")}
      metaTitle="FAQ — Whoop! Whoop! Memory Game"
      metaDescription="How the free Whoop! Whoop! Daily memory game works, whether you need an account, and how it relates to the WHOOP fitness tracker (it doesn't)."
      path="/faq"
      updated="October 18, 2026"
    >
      <LegalText>{tr("Everything you need to know about Whoop! Whoop!")}</LegalText>
      {FAQ_ITEMS.map((item) => (
        <LegalSection key={item.q} heading={tr(item.q)}>
          <LegalText>{tr(item.a)}</LegalText>
          {item.list ? <LegalList items={item.list.map((line) => tr(line))} /> : null}
        </LegalSection>
      ))}
      <LegalSection heading={tr("Have more questions?")}>
        <LegalText>
          {tr("Reach out to")} <MailLink />.
        </LegalText>
      </LegalSection>
    </LegalPage>
);

export default FaqPage;
