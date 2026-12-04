import { Resend } from "resend";
import env from "./validateEnv";

const resend = new Resend(env.RESEND_API_KEY);

interface SendEmailOptions {
    to: string;
    subject: string;
    text: string;
    idempotencyKey: string;
}

export class EmailDeliveryError extends Error {
    constructor(
        public readonly providerCode: string,
        public readonly providerStatus: number | null
    ) {
        super("Email could not be sent.");
        this.name = "EmailDeliveryError";
    }
}

export async function sendEmail({
    to,
    subject,
    text,
    idempotencyKey,
}: SendEmailOptions): Promise<string> {
    if (
        !idempotencyKey.trim() ||
        idempotencyKey.length > 256
    ) {
        throw new Error("Invalid email idempotency key.");
    }

    const { data, error } = await resend.emails.send(
        {
            from: env.MAIL_FROM,
            to: [to],
            subject,
            text,
        },
        {
            idempotencyKey,
            signal: AbortSignal.timeout(20_000),
        }
    );

    if (error) {
        throw new EmailDeliveryError(
            error.name,
            error.statusCode ?? null
        );
    }

    if (!data?.id) {
        throw new EmailDeliveryError(
            "missing_email_id",
            null
        );
    }

    return data.id;
}
