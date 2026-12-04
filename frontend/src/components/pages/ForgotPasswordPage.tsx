import { FormEvent, useState } from "react";
import { Alert, Container, Form } from "react-bootstrap";
import { Link } from "react-router-dom";
import { accountErrorMessage, forgotPassword } from "../../network/account_api";
import style from "../../styles/Account.module.css";

const ForgotPasswordPage = () => {
    const [email, setEmail] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true); setError("");
        try { setMessage((await forgotPassword(email.trim())).message); }
        catch (failure) { setError(accountErrorMessage(failure)); }
        finally { setBusy(false); }
    }
    return (
        <main className={style.page}>
            <Container><div className={style.standalone}><section className={style.card}>
                <h1 className={style.title}>Forgot password?</h1>
                <p className={style.muted}>Enter the email address associated with your account. We will send you a password reset link.</p>
                {error && <Alert variant="danger" role="alert">{error}</Alert>}
                {message ? <Alert variant="success" role="status">{message}</Alert> : (
                    <Form onSubmit={submit}>
                        <Form.Group controlId="forgot-password-email">
                            <Form.Label>Email</Form.Label>
                            <Form.Control autoFocus required type="email" autoComplete="email" maxLength={254} value={email} disabled={busy} onChange={e => setEmail(e.target.value)} />
                        </Form.Group>
                        <div className={style.formActions}><button className={style.button} type="submit" disabled={busy}>{busy ? "Submitting…" : "Send reset link"}</button></div>
                    </Form>
                )}
                <div className={style.formActions}><Link to="/login">Back to sign in</Link></div>
            </section></div></Container>
        </main>
    );
};
export default ForgotPasswordPage;
