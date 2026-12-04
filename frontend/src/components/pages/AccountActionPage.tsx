import { FormEvent, useEffect, useRef, useState } from "react";
import { Alert, Container, Form } from "react-bootstrap";
import { useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../../network/account_api";
import { AppDispatch } from "../../store/store";
import { clearUser, fetchUser } from "../../store/features/user/userSlice";
import style from "../../styles/Account.module.css";

const purposes: api.AccountPurpose[] = ["verify-email", "reset-password", "change-email-old", "change-email-new"];
const titles: Record<api.AccountPurpose, string> = {
    "verify-email": "Verify email", "reset-password": "Reset password",
    "change-email-old": "Approve email change", "change-email-new": "Verify new email",
};

function readProof(hash: string) {
    const params = new URLSearchParams(hash.slice(1));
    const purpose = params.get("purpose") as api.AccountPurpose;
    const token = params.get("token") ?? "";
    return purposes.includes(purpose) && /^[a-f0-9]{64}$/.test(token) ? { purpose, token } : null;
}

const AccountActionPage = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch<AppDispatch>();
    // Capture only in memory, then remove the secret from browser history.
    const [proof, setProof] = useState<ReturnType<typeof readProof>>(null);
    const [captured, setCaptured] = useState(false);
    const proofRevision = useRef(0);
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<api.AccountResult | null>(null);
    const [error, setError] = useState("");
    const [details, setDetails] = useState<{ newEmail: string | null } | null>(null);
    const [linkCheckRevision, setLinkCheckRevision] = useState(0);
    useEffect(() => {
        const capture = () => {
            const hash = window.location.hash;
            if (hash) {
                proofRevision.current++;
                setProof(readProof(hash));
                setDetails(null); setResult(null); setError("");
                setPassword(""); setConfirm(""); setBusy(false);
                navigate(window.location.pathname, { replace: true });
            }
            setCaptured(true);
        };
        capture();
        window.addEventListener("hashchange", capture);
        window.addEventListener("popstate", capture);
        return () => {
            window.removeEventListener("hashchange", capture);
            window.removeEventListener("popstate", capture);
        };
    }, [navigate]);
    useEffect(() => {
        if (!proof) return;
        let active = true;
        void api.actionDetails(proof.purpose, proof.token)
            .then(value => { if (active) setDetails(value); })
            .catch(failure => { if (active) setError(api.accountErrorMessage(failure)); });
        return () => { active = false; };
    }, [proof, linkCheckRevision]);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!proof || !details || busy || result) return;
        setError("");
        if (proof.purpose === "reset-password") {
            const invalid = api.passwordValidationError(password);
            if (invalid) { setError(invalid); return; }
            if (password !== confirm) { setError("Passwords do not match."); return; }
        }
        setBusy(true);
        const revision = proofRevision.current;
        try {
            const response = await api.completeAction(proof.purpose, proof.token, password || undefined, confirm || undefined);
            if (revision !== proofRevision.current) return;
            setPassword(""); setConfirm(""); setResult(response);
            if (response.requiresLogin) dispatch(clearUser());
            else void dispatch(fetchUser());
        } catch (failure) { if (revision === proofRevision.current) setError(api.accountErrorMessage(failure)); }
        finally { if (revision === proofRevision.current) setBusy(false); }
    }
    return (
        <main className={style.page}><Container><div className={style.standalone}><section className={style.card}>
            <h1 className={style.title}>{proof ? titles[proof.purpose] : "Account link"}</h1>
            {!captured ? <p role="status">Checking your link…</p> : !proof ? <>
                <Alert variant="warning">This link is missing or invalid. Open the full link from your email, or request a new one.</Alert>
                <Link to="/account/user-settings">Account settings</Link> · <Link to="/forgot-password">Reset password</Link>
            </> : result ? <>
                <Alert variant="success" role="status">{result.message}</Alert>
                <Link to={result.requiresLogin ? "/login" : "/account/user-settings"}>{result.requiresLogin ? "Sign in" : "Go to account settings"}</Link>
            </> : <>
                <p className={style.muted}>{proof.purpose === "change-email-old"
                    ? "Approve the requested email change. We will then send a final verification link to your new address."
                    : proof.purpose === "change-email-new" ? "Confirm this address to finish your email change. All sessions will be signed out."
                    : proof.purpose === "reset-password" ? "Choose a new password. All sessions will be signed out after the reset."
                    : "Confirm ownership of your email address to enable buying, selling and messaging."}</p>
                {error && <Alert variant="danger" role="alert">{error} <Link to={proof.purpose === "reset-password" ? "/forgot-password" : "/account/user-settings"}>Request a new link</Link></Alert>}
                {error && !details && <button className={style.button} type="button" onClick={() => { setError(""); setLinkCheckRevision(value => value + 1); }}>Retry link check</button>}
                {details?.newEmail && <p className={style.email}>New email: <strong>{details.newEmail}</strong></p>}
                {!details && !error && <p role="status">Checking your link…</p>}
                <Form onSubmit={submit}>
                    {proof.purpose === "reset-password" && <fieldset disabled={busy}>
                        <Form.Group className={style.formGroup} controlId="reset-new-password">
                            <Form.Label>New password</Form.Label>
                            <Form.Control autoFocus required type="password" autoComplete="new-password" maxLength={72} value={password} onChange={e => setPassword(e.target.value)} aria-describedby="reset-password-help" />
                            <Form.Text id="reset-password-help">8-32 characters, at least one uppercase letter, one lowercase letter and one number.</Form.Text>
                        </Form.Group>
                        <Form.Group className={style.formGroup} controlId="reset-confirm-password">
                            <Form.Label>Confirm new password</Form.Label>
                            <Form.Control required type="password" autoComplete="new-password" maxLength={72} value={confirm} onChange={e => setConfirm(e.target.value)} />
                        </Form.Group>
                    </fieldset>}
                    <div className={style.formActions}><button className={style.button} type="submit" disabled={busy || !details}>{busy ? "Processing…" : titles[proof.purpose]}</button></div>
                </Form>
            </>}
        </section></div></Container></main>
    );
};
export default AccountActionPage;
