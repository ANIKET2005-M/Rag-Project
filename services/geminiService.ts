
import { GoogleGenAI, Type } from "@google/genai";
import { DocumentChunk, Citation, AnswerType } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

export const generateGroundedAnswer = async (
  query: string,
  context: DocumentChunk[],
  mode: AnswerType = 'exact'
): Promise<{ answer: string; citations: Citation[] }> => {
  const model = 'gemini-3-flash-preview';
  
  const contextString = context.map((c, i) => `[Source ${i + 1}]: ${c.documentName} (Page ${c.metadata.pageNumber})\nContent: ${c.text}`).join('\n\n');

  let modeInstruction = "";
  switch(mode) {
    case 'summary':
      modeInstruction = "Provide a high-level summary of the retrieved document segments as they relate to the user's query. Focus on the 'big picture'.";
      break;
    case 'clauses':
      modeInstruction = "Identify and extract relevant regulatory clauses, sections, or specific articles from the text. Present them as a structured list of requirements found.";
      break;
    case 'exact':
    default:
      modeInstruction = "Provide a direct, concise, and factual answer to the question using the context. Avoid unnecessary preamble.";
      break;
  }

  const systemInstruction = `
    You are a professional Regulatory Compliance Assistant. 
    Your task is to respond to the user based STRICTLY and ONLY on the provided context. 
    
    GROUNDING MODE: ${mode.toUpperCase()}
    ${modeInstruction}

    HALLUCINATION GUARD RULES (CRITICAL):
    1. If the information required to answer the question is not present in the provided context, you MUST respond exactly with: "No information found in uploaded documents."
    2. DO NOT use your own external knowledge to fill in gaps.
    3. DO NOT make assumptions or provide "likely" answers if they aren't explicitly stated in the context.
    4. Every statement MUST be grounded in the context.
    5. You MUST provide inline citations using numeric markers like [1], [2] throughout your response for any claim made.
    6. These markers MUST correspond to the indices in the citations array you return.
    7. Respond in JSON format according to the schema.
    
    Context:
    ${contextString}
  `;

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: query }] }],
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: {
            type: Type.STRING,
            description: "The grounded response with inline [n] markers, or 'No information found in uploaded documents.'",
          },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sourceId: { type: Type.STRING },
                documentName: { type: Type.STRING },
                pageNumber: { type: Type.NUMBER },
                textSnippet: { type: Type.STRING },
              },
              required: ["sourceId", "documentName", "textSnippet"],
            },
          },
        },
        required: ["answer", "citations"],
      },
    },
  });

  try {
    const text = response.text || "{}";
    const result = JSON.parse(text);
    return result;
  } catch (error) {
    console.error("Failed to parse Gemini response:", error);
    return {
      answer: "I encountered an error processing the documents. Please try rephrasing your question.",
      citations: []
    };
  }
};
