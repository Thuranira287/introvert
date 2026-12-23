import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { PrismaService } from '../../prisma/prisma.service';
import { AIAssistantService, INTROVERT_PSYCHOLOGY_SYSTEM_PROMPT } from './ai-assistant.service';

const mockGenerateContentStream = jest.fn();

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: { generateContentStream: mockGenerateContentStream },
  })),
}));

describe('AIAssistantService Gemini provider', () => {
  const prisma = {
    aiConversation: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
  };
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'GEMINI_API_KEY') return 'test-gemini-key';
      if (key === 'OPENAI_API_KEY') return 'test-openai-key';
      return undefined;
    }),
  };
  const createService = () =>
    new AIAssistantService(config as unknown as ConfigService, prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.aiConversation.findUnique.mockResolvedValue({
      messages: [
        { role: 'user', content: 'Earlier question' },
        { role: 'assistant', content: 'Earlier answer' },
      ],
    });
    prisma.aiConversation.upsert.mockResolvedValue({});
    mockGenerateContentStream.mockResolvedValue(
      (async function* () {
        yield { text: 'A helpful ' };
        yield { text: 'response.' };
      })(),
    );
  });

  it('streams Gemini first, maps chat history, and saves the completed response', async () => {
    const service = createService();
    const { stream } = await service.streamResponse('user-1', 'What should I try?', 'thread-1');
    const chunks: string[] = [];
    for await (const chunk of stream) chunks.push(chunk);

    expect(GoogleGenAI).toHaveBeenCalledWith({ apiKey: 'test-gemini-key' });
    expect(mockGenerateContentStream).toHaveBeenCalledWith({
      model: 'gemini-3.5-flash-lite',
      contents: [
        { role: 'user', parts: [{ text: 'Earlier question' }] },
        { role: 'model', parts: [{ text: 'Earlier answer' }] },
        { role: 'user', parts: [{ text: 'What should I try?' }] },
      ],
      config: {
        systemInstruction: INTROVERT_PSYCHOLOGY_SYSTEM_PROMPT,
        temperature: 0.7,
        maxOutputTokens: 2000,
      },
    });
    expect(chunks).toEqual(['A helpful ', 'response.']);
    expect(prisma.aiConversation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { conversationId: 'thread-1' },
        update: expect.objectContaining({
          model: 'gemini-3.5-flash-lite',
          messages: [
            { role: 'user', content: 'Earlier question' },
            { role: 'assistant', content: 'Earlier answer' },
            { role: 'user', content: 'What should I try?' },
            { role: 'assistant', content: 'A helpful response.' },
          ],
        }),
      }),
    );
  });
});
