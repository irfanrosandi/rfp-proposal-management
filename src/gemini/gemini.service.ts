import {
  Injectable,
  BadGatewayException,
  GatewayTimeoutException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai'; // nosemgrep: ai.typescript.detect-gemini.detect-gemini,ai.generic.detect-generic-ai-gem.detect-generic-ai-gem

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly genAI: GoogleGenerativeAI; // nosemgrep: ai.generic.detect-generic-ai-gem.detect-generic-ai-gem
  private readonly modelName: string;
  private readonly timeoutMs: number;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.getOrThrow<string>('GEMINI_API_KEY');
    this.genAI = new GoogleGenerativeAI(apiKey); // nosemgrep: ai.typescript.detect-gemini.detect-gemini,ai.generic.detect-generic-ai-gem.detect-generic-ai-gem
    this.modelName = this.configService.get<string>(
      'GEMINI_MODEL',
      'gemini-2.5-pro',
    );
    this.timeoutMs = this.configService.get<number>('GEMINI_TIMEOUT_MS', 30000);
  }

  /**
   * Send the "magic backpack" prompt to Gemini and return the story.
   * This is a connectivity test — the response is logged and returned
   * as a stub in the assess endpoint response.
   */
  async tellMagicBackpackStory(): Promise<string> {
    try {
      const model = this.genAI.getGenerativeModel({ model: this.modelName }); // nosemgrep: ai.typescript.detect-gemini.detect-gemini

      const result = await Promise.race([
        model.generateContent('Tell me a story about a magic backpack'),
        this.createTimeout(),
      ]);

      const response = result;
      const text = response.response.text();

      this.logger.log(
        `Gemini "Magic Backpack" story received (${text.length} chars)`,
      );
      return text;
    } catch (error) {
      return this.handleGeminiError(error);
    }
  }

  private createTimeout(): Promise<never> {
    return new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(new GatewayTimeoutException('Gemini API request timed out')),
        this.timeoutMs,
      ),
    );
  }

  private handleGeminiError(error: unknown): never {
    if (error instanceof GatewayTimeoutException) {
      this.logger.error('Gemini API timeout');
      throw error;
    }

    const message = error instanceof Error ? error.message : 'Unknown error';

    if (
      message.includes('API_KEY') ||
      message.includes('401') ||
      message.includes('403')
    ) {
      this.logger.error('Gemini API authentication error (API key issue)');
      throw new BadGatewayException(
        'Gemini API configuration error. Please verify the API key.',
      );
    }

    if (message.includes('429') || message.includes('RATE_LIMIT')) {
      this.logger.error('Gemini API rate limit exceeded');
      throw new BadGatewayException(
        'Gemini API rate limit exceeded. Please try again later.',
      );
    }

    this.logger.error(`Gemini API error: ${message}`);
    throw new BadGatewayException(`Gemini API call failed: ${message}`);
  }
}
