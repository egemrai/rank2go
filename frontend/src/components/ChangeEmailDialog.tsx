import { FormEvent, useState } from "react";
import { Alert, Form, Modal } from "react-bootstrap";
import { Link } from "react-router-dom";
import { AccountResult, accountErrorMessage, changeEmail } from "../network/account_api";
import style from "../styles/Account.module.css";

interface ChangeEmailDialogProps {
    onClose: () => void;
    onComplete: (result: AccountResult) => void;
}

const ChangeEmailDialog = ({ onClose, onComplete }: ChangeEmailDialogProps) => {
    const [newEmail, setNewEmail] = useState("");
    const [confirmEmail, setConfirmEmail] = useState("");
    const [currentPassword, setCurrentPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setError("");
        if (newEmail !== confirmEmail) {
            setError("Email addresses do not match.");
            return;
        }
        setBusy(true);
        try {
            const result = await changeEmail(newEmail.trim(), confirmEmail.trim(), currentPassword);
            setNewEmail("");
            setConfirmEmail("");
            setCurrentPassword("");
            onComplete(result);
        } catch (failure) {
            setError(accountErrorMessage(failure));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Modal show onHide={() => { if (!busy) onClose(); }} centered className={style.dialog} backdrop={busy ? "static" : true} keyboard={!busy} aria-labelledby="change-email-title">
            <Modal.Header closeButton={!busy}>
                <Modal.Title id="change-email-title">Change email</Modal.Title>
            </Modal.Header>
            <Form onSubmit={submit}>
                <Modal.Body>
                    <p className={style.muted}>Approve the change from your current email first, then verify your new address.</p>
                    {error && <Alert variant="danger" role="alert">{error}</Alert>}
                    <fieldset disabled={busy}>
                        <Form.Group className={style.formGroup} controlId="change-email-new">
                            <Form.Label>New email</Form.Label>
                            <Form.Control autoFocus required type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} value={newEmail} onChange={e => setNewEmail(e.target.value)} />
                        </Form.Group>
                        <Form.Group className={style.formGroup} controlId="change-email-confirm">
                            <Form.Label>Confirm new email</Form.Label>
                            <Form.Control required type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} value={confirmEmail} onChange={e => setConfirmEmail(e.target.value)} />
                        </Form.Group>
                        <Form.Group className={style.formGroup} controlId="change-email-current-password">
                            <Form.Label>Current password</Form.Label>
                            <Form.Control required type="password" autoComplete="current-password" maxLength={72} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
                        </Form.Group>
                    </fieldset>
                    <p className="mt-3 mb-0"><Link to="/forgot-password" onClick={() => { if (!busy) onClose(); }}>Forgot your password?</Link></p>
                </Modal.Body>
                <Modal.Footer>
                    <button className={style.button} type="submit" disabled={busy}>{busy ? "Processing…" : "Continue"}</button>
                </Modal.Footer>
            </Form>
        </Modal>
    );
};

export default ChangeEmailDialog;
