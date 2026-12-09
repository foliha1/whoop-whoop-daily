import React from "react";
import LegalPage, {
  LegalList,
  LegalSection,
  LegalText,
  MailLink,
} from "@/components/LegalPage";

const UPDATED = "5 November 2026";

const PrivacyPage: React.FC = () => (
  <LegalPage
    title="Privacy"
    legalEnglishOnly
    metaTitle="Privacy Policy — Whoop! Whoop! Daily and Together"
    metaDescription="What Whoop! Whoop! Daily and Together collect: an email only if you give it, a random visitor ID, your Together display name, and anonymous gameplay events. No ads, no cross-site tracking."
    path="/privacy"
    updated={UPDATED}
  >
    <LegalText>
      Whoop! Whoop! is a free memory game made by Oleeha &amp; Co. This
      page describes exactly what they collect and why. You never need an account, and you can
      play without giving us anything.
    </LegalText>

    <LegalSection heading="Accounts">
      <LegalText>
        Accounts are optional and nobody needs one to play. If you sign in, we send a one-time code
        to confirm an email is yours before showing its history. Your account stores that email,
        the date you signed in, the browsers you signed in on, and your Daily results, so your
        score, streak and badges follow you to any device.
      </LegalText>
      <LegalText>
        Signing in does not add you to any mailing list. We ask separately whether you want our
        emails — the daily puzzle reminder, plus the odd game update — and store your yes or no
        with the time you answered.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Your email address">
      <LegalText>
        We collect an email address only when you type one in and submit it, and only so we can
        email you about the game. It is stored in our own database and also sent to
        ActiveCampaign, the email provider we use to send our emails on our behalf.
      </LegalText>
      <LegalText>
        If you subscribe, two things arrive in your inbox: the daily puzzle reminder each morning,
        and now and then a short note when something new happens in the game — a new mode, a
        seasonal look, or a change worth knowing about. Nothing else: no marketing drip, no offers
        from anyone else, and your address is never sold or shared for advertising.
      </LegalText>
      <LegalText>
        You can unsubscribe at any time using the link in any email we send, turn off Daily email
        in Settings, or write to <MailLink />.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Your visitor ID">
      <LegalText>
        When you first play, the game stores a random visitor ID in your browser. It is used to
        remember your streak, your stats, and that you have already played today. It is not tied to
        your name or to any other identifier, and it is not shared with anyone.
      </LegalText>
      <LegalText>
        If you sign in, we link that visitor ID to your account so your streak can follow you to
        another device. Clearing your browser storage removes the ID; signing in again restores
        your history.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Display names in Together">
      <LegalText>
        Whoop! Whoop! Together asks for a display name so other players at your table know who is
        who. It is up to six characters and you choose it. It is shown to everyone at your table
        while you play, so do not use your full name or anything you would not want a stranger to
        see.
      </LegalText>
      <LegalText>
        We store your display name with your table so the game can show scores. It is not linked to
        your email address and it is not used for anything else.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Tables in Together">
      <LegalText>
        A Together table has a six-character code. Anyone who has the code can join, so a table is
        only as private as the code you share. There is no password and no invitation list.
      </LegalText>
      <LegalText>
        While a game is running we store the table, who is sitting at it, and a record of each claim
        so the game can decide who called a match first. These records exist to make the game work
        and are not used to build a profile of you.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Gameplay events">
      <LegalText>
        We record anonymous events about how the game is played: rounds solved, misses, peeks,
        shares, and where a visit came from (the referring site or a campaign tag in the link). We
        use this to see which puzzles are too hard or too easy and to improve the game. These events
        carry the random visitor ID, never a name or an email.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Game results and stats">
      <LegalText>
        When you finish a game we save the result (for example score, pairs found, claims made and
        how long a win took) so your stats can show. Signed in, these are saved to your account;
        otherwise they stay on your device. We also note which tables you started, so your stats
        can count them.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Who helps us run the game">
      <LegalText>
        Our hosting and database providers store and process the data above on our behalf, and
        ActiveCampaign sends our emails. They may only use it to provide that service to
        us.
      </LegalText>
    </LegalSection>

    <LegalSection heading="How long we keep it">
      <LegalText>
        We keep your account and results until you delete them, and your email until you
        unsubscribe or ask us to remove it. Table records exist for running games and are cleaned
        up afterwards. Anonymous gameplay events may be kept to understand the game over time.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Your rights">
      <LegalText>
        You can ask to see, correct, export or delete your data, or object to how we use it, by
        writing to <MailLink />. If you are in the EU or UK, you can also complain to your local
        data protection authority.
      </LegalText>
    </LegalSection>

    <LegalSection heading="What we do not do">
      <LegalList
        items={[
          "No advertising, and no ad networks.",
          "No tracking of you across other websites.",
          "No selling or renting of your data to anyone.",
          "No third-party analytics or advertising trackers in the game.",
        ]}
      />
    </LegalSection>

    <LegalSection heading="Unsubscribing and deletion">
      <LegalText>
        To stop the emails, use the unsubscribe link in any email, turn off Daily email in Settings,
        or write to <MailLink />. To delete your account and all its data, sign in and choose
        Delete Account in Settings; it takes effect immediately. You can also write to have
        your email address and your stored results deleted, write to <MailLink /> from the address
        you signed up with and ask for deletion. We will remove your address from our database and
        from ActiveCampaign, along with the results tied to it.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Children">
      <LegalText>
        The game is suitable for all ages, but we ask that anyone under 13 does not submit an email
        address without a parent or guardian's involvement.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Changes">
      <LegalText>
        If what we collect changes, we will update this page and the date at the top of it.
      </LegalText>
    </LegalSection>

    <LegalSection heading="Contact">
      <LegalText>
        Questions about any of this: <MailLink />.
      </LegalText>
    </LegalSection>
  </LegalPage>
);

export default PrivacyPage;
