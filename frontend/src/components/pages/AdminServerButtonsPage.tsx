import { useRef, useState } from "react";
import { Button, Form, Modal, Spinner } from "react-bootstrap";
import { AdminServerAction, adminServerActions, runAdminServerAction } from "../../network/admin_api";
import style from "../../styles/AdminPage.module.css";

interface ActionResult {
    status: "success" | "error";
    message: string;
}

const AdminServerButtonsPage = () => {
    const [runningId, setRunningId] = useState<string | null>(null);
    const [results, setResults] = useState<Record<string, ActionResult>>({});
    const [offerId, setOfferId] = useState("");
    const [confirmation, setConfirmation] = useState<AdminServerAction | null>(null);
    const running = useRef(false);

    async function executeAction(action: AdminServerAction) {
        if (running.current) return;
        running.current = true;
        setRunningId(action.id);
        setResults(previous => {
            const next = { ...previous };
            delete next[action.id];
            return next;
        });

        try {
            const message = await runAdminServerAction(action.id, offerId);
            setResults(previous => ({ ...previous, [action.id]: { status: "success", message } }));
        } catch (error) {
            const message = error instanceof Error ? error.message : "The request could not be completed.";
            setResults(previous => ({ ...previous, [action.id]: { status: "error", message } }));
        } finally {
            running.current = false;
            setRunningId(null);
        }
    }

    return (
        <>
            <h1 className={style.sectionTitle}>Server Buttons</h1>
            <p className={style.sectionDescription}>Run server operations and view their responses.</p>
            <div className={style.actionList}>
                {adminServerActions.map(action => {
                    const result = results[action.id];
                    const invalidOfferId = action.requiresOfferId && !/^[a-f\d]{24}$/i.test(offerId.trim());

                    return (
                        <section key={action.id} className={style.actionCard} aria-labelledby={`${action.id}-title`}>
                            <div className={style.actionRow}>
                                <div className={style.actionDetails}>
                                    <h2 id={`${action.id}-title`} className={style.actionName}>{action.id}</h2>
                                    <p className={style.actionDescription}>{action.description}</p>
                                    {action.requiresOfferId && (
                                        <Form.Group controlId="admin-offer-id" className={style.offerIdField}>
                                            <Form.Label>Offer ID</Form.Label>
                                            <Form.Control
                                                value={offerId}
                                                onChange={event => setOfferId(event.target.value)}
                                                placeholder="24-character ObjectId"
                                                disabled={runningId !== null}
                                                autoComplete="off"
                                            />
                                        </Form.Group>
                                    )}
                                </div>
                                <Button
                                    variant={action.confirmation ? "outline-danger" : "primary"}
                                    disabled={action.unavailable || runningId !== null || Boolean(invalidOfferId)}
                                    aria-label={`Run ${action.id}`}
                                    onClick={() => {
                                        if (action.confirmation) setConfirmation(action);
                                        else void executeAction(action);
                                    }}
                                >
                                    {runningId === action.id ? (
                                        <><Spinner size="sm" aria-hidden="true" className="me-2" />Running...</>
                                    ) : action.unavailable ? "Unavailable" : "Run"}
                                </Button>
                            </div>
                            {runningId === action.id && <p role="status" className="mt-3 mb-0">Running {action.id}...</p>}
                            {result && (
                                <div
                                    className={`${style.actionResult} ${result.status === "error" ? style.errorResult : ""}`}
                                    role={result.status === "error" ? "alert" : "status"}
                                >
                                    <p className={style.resultTitle}>{result.status === "error" ? "Error" : "Response"}</p>
                                    <pre className={style.resultBody}>{result.message}</pre>
                                </div>
                            )}
                        </section>
                    );
                })}
            </div>
            <Modal show={confirmation !== null} onHide={() => setConfirmation(null)} centered>
                <Modal.Header closeButton>
                    <Modal.Title>Confirm operation</Modal.Title>
                </Modal.Header>
                <Modal.Body>{confirmation?.confirmation}</Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => setConfirmation(null)}>Cancel</Button>
                    <Button variant="danger" onClick={() => {
                        if (!confirmation) return;
                        const action = confirmation;
                        setConfirmation(null);
                        void executeAction(action);
                    }}>Run operation</Button>
                </Modal.Footer>
            </Modal>
        </>
    );
};

export default AdminServerButtonsPage;
