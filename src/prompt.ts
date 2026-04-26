import * as readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

export async function confirm(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const answer = await rl.question(question);
    return answer.trim() === 'y' || answer.trim() === 'Y';
  } finally {
    rl.close();
  }
}
