import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { GeminiService } from './gemini.service';

const mockGenerateContent = jest.fn();

jest.mock('@google/generative-ai', () => ({ // nosemgrep: ai.generic.detect-generic-ai-gem.detect-generic-ai-gem
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({ // nosemgrep: ai.generic.detect-generic-ai-gem.detect-generic-ai-gem
    getGenerativeModel: jest.fn().mockReturnValue({
      generateContent: mockGenerateContent,
    }),
  })),
}));

describe('GeminiService', () => {
  let service: GeminiService;

  beforeEach(async () => {
    mockGenerateContent.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GeminiService,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: jest.fn().mockReturnValue('test-api-key'),
            get: jest
              .fn()
              .mockImplementation((key: string, defaultVal: unknown) => {
                if (key === 'GEMINI_MODEL') return 'gemini-2.5-pro';
                if (key === 'GEMINI_TIMEOUT_MS') return 30000;
                return defaultVal;
              }),
          },
        },
      ],
    }).compile();

    service = module.get<GeminiService>(GeminiService);
  });

  it('should return story text on successful call', async () => {
    mockGenerateContent.mockResolvedValue({
      response: {
        text: () => 'Once upon a time there was a magic backpack...',
      },
    });

    const result = await service.tellMagicBackpackStory();
    expect(result).toBe('Once upon a time there was a magic backpack...');
    expect(mockGenerateContent).toHaveBeenCalledWith(
      'Tell me a story about a magic backpack',
    );
  });

  it('should throw BadGatewayException on API key error', async () => {
    mockGenerateContent.mockRejectedValue(new Error('API_KEY invalid'));

    await expect(service.tellMagicBackpackStory()).rejects.toThrow(
      BadGatewayException,
    );
  });

  it('should throw BadGatewayException on 403 error', async () => {
    mockGenerateContent.mockRejectedValue(new Error('403 Forbidden'));

    await expect(service.tellMagicBackpackStory()).rejects.toThrow(
      BadGatewayException,
    );
  });

  it('should throw BadGatewayException on rate limit (429)', async () => {
    mockGenerateContent.mockRejectedValue(new Error('429 Too Many Requests'));

    await expect(service.tellMagicBackpackStory()).rejects.toThrow(
      BadGatewayException,
    );
  });

  it('should throw BadGatewayException on generic error', async () => {
    mockGenerateContent.mockRejectedValue(new Error('Network failure'));

    await expect(service.tellMagicBackpackStory()).rejects.toThrow(
      BadGatewayException,
    );
  });

  it('should throw GatewayTimeoutException on timeout', async () => {
    const timeoutService = await createServiceWithTimeout(100);
    mockGenerateContent.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 500)),
    );

    await expect(timeoutService.tellMagicBackpackStory()).rejects.toThrow(
      GatewayTimeoutException,
    );
  });

  it('should not expose API key in error messages', async () => {
    mockGenerateContent.mockRejectedValue(
      new Error('API_KEY is invalid: test-api-key'),
    );

    try {
      await service.tellMagicBackpackStory();
    } catch (error) {
      expect((error as BadGatewayException).message).not.toContain(
        'test-api-key',
      );
    }
  });
});

async function createServiceWithTimeout(
  timeoutMs: number,
): Promise<GeminiService> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [
      GeminiService,
      {
        provide: ConfigService,
        useValue: {
          getOrThrow: jest.fn().mockReturnValue('test-api-key'),
          get: jest.fn().mockImplementation((key: string) => {
            if (key === 'GEMINI_MODEL') return 'gemini-2.5-pro';
            if (key === 'GEMINI_TIMEOUT_MS') return timeoutMs;
            return undefined;
          }),
        },
      },
    ],
  }).compile();

  return module.get<GeminiService>(GeminiService);
}
