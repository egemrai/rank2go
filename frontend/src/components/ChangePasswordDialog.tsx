import { FormEvent, useState } from "react";
import { Alert, Form, Modal } from "react-bootstrap";
import { Link } from "react-router-dom";
import { AccountResult, accountErrorMessage, changePassword, passwordValidationError } from "../network/account_api";
import style from "../styles/Account.module.css";

interface ChangePasswordDialogProps {
    onClose: () => void;
    onComplete: (result: AccountResult) => void;
}

const ChangePasswordDialog = ({ onClose, onComplete }: ChangePasswordDialogProps) => {
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [currentPassword, setCurrentPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setError("");
        if (newPassword !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }
        const invalid = passwordValidationError(newPassword);
        if (invalid) {
            setError(invalid);
            return;
        }
        setBusy(true);
        try {
            const result = await changePassword(currentPassword, newPassword, confirmPassword);
            setNewPassword("");
            setConfirmPassword("");
            setCurrentPassword("");
            onComplete(result);
        } catch (failure) {
            setError(accountErrorMessage(failure));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Modal show onHide={() => { if (!busy) onClose(); }} centered className={style.dialog} backdrop={busy ? "static" : true} keyboard={!busy} aria-labelledby="change-password-title">
            <Modal.Header closeButton={!busy}>
                <Modal.Title id="change-password-title">Change password</Modal.Title>
            </Modal.Header>
            <Form onSubmit={submit}>
                <Modal.Body>
                    <p className={style.muted}>Confirm your current password to set a new one. All sessions will be signed out after the change.</p>
                    {error && <Alert variant="danger" role="alert">{error}</Alert>}
                    <fieldset disabled={busy}>
                        <Form.Group className={style.formGroup} controlId="change-password-new">
                            <Form.Label>New password</Form.Label>
                            <Form.Control autoFocus required type="password" autoComplete="new-password" maxLength={72} value={newPassword} onChange={e => setNewPassword(e.target.value)} aria-describedby="change-password-help" />
                        </Form.Group>
                        <Form.Group className={style.formGroup} controlId="change-password-confirm">
                            <Form.Label>Confirm new password</Form.Label>
                            <Form.Control required type="password" autoComplete="new-password" maxLength={72} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
                        </Form.Group>
                        <Form.Text id="change-password-help">8-32 characters, at least one uppercase letter, one lowercase letter and one number.</Form.Text>
                        <Form.Group className={style.formGroup} controlId="change-password-current">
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

export default ChangePasswordDialog;
