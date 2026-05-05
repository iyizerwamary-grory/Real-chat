import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function summarizeChat(messages: { sender: string, content: string }[]) {
  if (messages.length === 0) return "No messages to summarize.";
  
  const prompt = `Summarize the following chat conversation concisely, highlighting key points and decisions:
  ${messages.map(m => `${m.sender}: ${m.content}`).join("\n")}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "Could not generate summary.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "AI summarization unavailable.";
  }
}

export async function describeImage(base64Image: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          { text: "Describe this image in a poetic, atmospheric way for a social media caption." },
          { inlineData: { mimeType: "image/jpeg", data: base64Image } }
        ]
      }
    });
    return response.text || "A beautiful moment captured.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Visual analysis unavailable.";
  }
}
