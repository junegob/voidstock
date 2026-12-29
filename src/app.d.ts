declare global {
	namespace App {
		interface Locals {
			/** The account this browser is logged in to. Every query for personal data uses this and nothing sent by the browser. */
			account: string | null;
			/** The name they chose. Null for new people. */
			name: string | null;
		}
	}
}
export {};
