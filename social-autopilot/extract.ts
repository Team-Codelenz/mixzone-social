import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import type { NewsItem } from "./rss.ts";

export const MODEL = "claude-haiku-5-5";

export const STAGES = ["rumour", "negotiation", "done", "confirmed", "collapsed"] as const;
export type Stage = typeof STAGES[number];

export interface TransferFact {
  is_transfer: boolean;
  player_first_name: string | null;
  player_last_name: string | null;
  position: string | null;
  age: number | null;
  from_club: string | null;
  to_club: string | null;
  fee_millions: number | null;
  is_loan: boolean;
  stage: Stage;
  league: string | null;
  from_color: string | null;
  to_color: string | null;
  summary: string;
  uncertain: boolean;
}

export const FACT_SCHEMA = {
  type: "object",
  properties: {
    is_transfer: { type: "boolean" },
    player_first_name: { type: ["string", "null"] },
    player_last_name: { type: ["string", "null"] },
    position: { type: ["string", "null"] },
    age: { type: ["integer", "null"] },
    from_club: { type: ["string", "null"] },
    to_club: { type: ["string", "null"] },
    fee_millions: { type: ["number", "null"] },
    is_loan: { type: "boolean" },
    stage: { type: "string", enum: [...STAGES] },
    league: { type: ["string", "null"] },
    from_color: { type: ["string", "null"] },
    to_color: { type: ["string", "null"] },
    summary: { type: "string" },
    uncertain: { type: "boolean" },
  },
  required: [
    "is_transfer",
    "player_first_name",
    "player_last_name",
    "position",
    "age",
    "from_club",
    "to_club",
    "fee_millions",
    "is_loan",
    "stage",
    "league",
    "from_color",
    "to_color",
    "summary",
    "uncertain",
  ],
  additionalProperties: false,
} as const;

export const SYSTEM_PROMPT = `You turn football news headlines into structured transfer facts for the Mixzone Instagram account.

Decide whether the item reports on one concrete player transfer between two named clubs. If it does, extract:
- the player's first and last name, position and age if given
- the club the player leaves (from_club) and the club he would join (to_club), with their common English names
- the fee in millions of euros if a fee is reported (convert pounds at 1.2), otherwise null
- is_loan when the move is a loan
- the stage: rumour (interest, links, first contact), negotiation (talks, bids, offers, a bid rejected), done (an agreement between the clubs or personal terms agreed and a medical booked), confirmed (a club has officially announced it), collapsed (the move is off)
- league: the league of to_club, written like "Premier League", "Bundesliga", "LaLiga", "Serie A", "Ligue 1", otherwise null
- from_color and to_color: the main kit colour of each club as a hex code like #C8102E, or null if you are not sure

Write summary as two short, neutral English sentences in your own words, British spelling, no quotes from the source, no emojis, no exclamation marks, nothing that reads like betting.

Set uncertain to true when the item covers several players, names no clear player or no clear second club, is a match report, an opinion piece or a quiz, or when you are unsure of any fact. Never invent facts that are not in the item. If it is not about one transfer, set is_transfer to false, uncertain to true, use nulls, stage rumour, is_loan false and an empty summary.`;

export function buildMessage(item: NewsItem): string {
  return [`Source: ${item.source}`, `Published: ${item.published || "unknown"}`, "", "<item>", item.title, item.summary, "</item>"].join(
    "\n",
  );
}

export type Extractor = (item: NewsItem) => Promise<TransferFact | null>;

const HEX = /^#[0-9a-fA-F]{6}$/;

export function sanitize(f: TransferFact): TransferFact {
  const fee = f.fee_millions;
  const age = f.age;
  return {
    ...f,
    fee_millions: fee !== null && fee > 0 && fee < 400 ? Math.round(fee * 10) / 10 : null,
    age: age !== null && age >= 15 && age <= 45 ? age : null,
    from_color: f.from_color && HEX.test(f.from_color) ? f.from_color.toUpperCase() : null,
    to_color: f.to_color && HEX.test(f.to_color) ? f.to_color.toUpperCase() : null,
    summary: f.summary.replace(/!+/g, ".").trim().slice(0, 260),
  };
}

export function usable(f: TransferFact): boolean {
  return f.is_transfer && !f.uncertain && !!f.player_last_name && !!f.from_club && !!f.to_club &&
    f.from_club.toLowerCase() !== f.to_club.toLowerCase() && f.summary.length > 20;
}

export function claudeExtractor(apiKey: string): Extractor {
  const client = new Anthropic({ apiKey });
  return async (item) => {
    let response;
    try {
      response = await client.messages.parse({
        model: MODEL,
        max_tokens: 2000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildMessage(item) }],
        output_config: { format: jsonSchemaOutputFormat(FACT_SCHEMA, { transform: false }), effort: "low" },
      });
    } catch (error) {
      if (error instanceof SyntaxError) return null;
      throw error;
    }
    if (response.stop_reason !== "end_turn") return null;
    const parsed = response.parsed_output as TransferFact | null;
    return parsed ? sanitize(parsed) : null;
  };
}

export function mockExtractor(): Extractor {
  return (item) => {
    const m = item.title.match(/([A-Z][a-zà-ÿ]+(?:\s[A-Z][a-zà-ÿ]+)?)/);
    return Promise.resolve(sanitize({
      is_transfer: true,
      player_first_name: "Sample",
      player_last_name: m ? m[1].split(" ").pop()! : "Player",
      position: "Midfielder",
      age: 24,
      from_club: "Sample Town",
      to_club: "Example United",
      fee_millions: 40,
      is_loan: false,
      stage: "negotiation",
      league: "Premier League",
      from_color: "#0F7A4A",
      to_color: "#1C3F8C",
      summary: "Example United are in talks over a move. This is sample text from the dry run.",
      uncertain: false,
    }));
  };
}
