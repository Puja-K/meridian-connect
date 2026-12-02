import { readFile, rename, writeFile } from "node:fs/promises";
import { z } from "zod";
import { attendees, sponsors } from "../src/features/meridian/data.ts";
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  EMBEDDING_SCHEMA_VERSION,
  embeddingInputs,
  textFingerprint,
} from "../src/features/meridian/embedding-profiles.ts";
import { validateEmbeddingFixture } from "../src/features/meridian/matching.ts";

const output = new URL("../src/features/meridian/embeddings.json", import.meta.url);
const inputs = embeddingInputs(attendees, sponsors);
const responseSchema = z.object({
  model: z.literal(EMBEDDING_MODEL),
  data: z.array(
    z.object({ index: z.number().int().nonnegative(), embedding: z.array(z.number()) }),
  ),
  usage: z.object({ prompt_tokens: z.number(), total_tokens: z.number() }),
});

async function generate(checkOnly: boolean) {
  try {
    const existing: unknown = JSON.parse(await readFile(output, "utf8"));
    validateEmbeddingFixture(existing, inputs);
    console.log(`Embeddings are current for all ${inputs.length} profiles.`);
    return;
  } catch (error) {
    if (checkOnly) throw error;
    console.log(
      error instanceof Error ? error.message : "Could not validate the embedding fixture.",
    );
  }

  const apiKey = process.env["OPENAI_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error(
      "Set OPENAI_API_KEY in your local environment, then run npm run embeddings:generate.",
    );
  }

  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      dimensions: EMBEDDING_DIMENSIONS,
      encoding_format: "float",
      input: inputs.map(({ text }) => text),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    // Error bodies can echo credentials. Report only HTTP status and request ID.
    const requestId = response.headers.get("x-request-id");
    throw new Error(
      `OpenAI embeddings request failed (HTTP ${response.status}${requestId ? `, request ${requestId}` : ""}).`,
    );
  }
  const parsed = responseSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error("OpenAI returned an invalid embedding response.");
  const { data, usage } = parsed.data;
  const vectors = new Map(data.map(({ index, embedding }) => [index, embedding]));
  if (data.length !== inputs.length || vectors.size !== inputs.length) {
    throw new Error("OpenAI returned incomplete or duplicate embedding indices.");
  }
  const fixture = {
    schemaVersion: EMBEDDING_SCHEMA_VERSION,
    model: EMBEDDING_MODEL,
    dimensions: EMBEDDING_DIMENSIONS,
    profiles: inputs.map(({ id, text }, index) => ({
      id,
      fingerprint: textFingerprint(text),
      vector: vectors.get(index),
    })),
  };
  validateEmbeddingFixture(fixture, inputs);
  const pending = new URL(`./embeddings.${process.pid}.tmp`, output);
  await writeFile(pending, JSON.stringify(fixture) + "\n");
  await rename(pending, output);
  console.log(
    `Saved ${data.length} ${EMBEDDING_MODEL} embeddings (${EMBEDDING_DIMENSIONS} dimensions). ` +
      `OpenAI usage: ${usage.prompt_tokens} input tokens, ${usage.total_tokens} total tokens.`,
  );
}

generate(process.argv.includes("--check")).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Embedding generation failed.");
  if (error instanceof Error && error.cause instanceof Error) console.error(error.cause.message);
  process.exitCode = 1;
});
