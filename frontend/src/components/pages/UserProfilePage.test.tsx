import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import * as api from "../../network/offers_api";
import UserProfilePage from "./UserProfilePage";
import { PublicReview } from "../../models/SoldOffer";

jest.mock("../../network/offers_api");
const network = api as jest.Mocked<typeof api>;
const alice = { id: "alice-id", month: 0, fullYear: 2024 };
const review: PublicReview = {
    _id: "review-id", title: "Delivered account", sellerId: alice.id, buyerId: "buyer-id",
    sellerRating: "positive", sellerComment: "Good", buyerRating: "positive", buyerComment: "",
};

function page() {
    return render(<MemoryRouter initialEntries={["/profile/alice"]}>
        <Link to="/profile/bob">Next profile</Link>
        <Routes><Route path="/profile/:username" element={<UserProfilePage />} /></Routes>
    </MemoryRouter>);
}

beforeEach(() => {
    jest.resetAllMocks();
    network.fetchUserIdByUsername.mockResolvedValue(alice);
    network.fetchOffersForUserProfile.mockResolvedValue([]);
    network.fetchBoughtOffersWithId.mockResolvedValue([]);
    network.fetchSoldOffersWithId.mockResolvedValue([]);
});

test("empty profile shows finite zero percentages", async () => {
    const view = page();
    expect(await screen.findByText("January 2024")).toBeInTheDocument();
    expect(screen.getAllByText("0.00%")).toHaveLength(2);
    expect(view.container).not.toHaveTextContent("NaN");
    expect(view.container).not.toHaveTextContent("Infinity");
});

test("ratings arriving asynchronously appear in the modal", async () => {
    network.fetchSoldOffersWithId.mockResolvedValue([review]);
    page();
    fireEvent.click(await screen.findByText("100.00%"));
    expect(await screen.findByText("Title: Delivered account")).toBeInTheDocument();
    expect(screen.getByText("Comment: Good")).toBeInTheDocument();
    expect(screen.queryByText("Show more")).not.toBeInTheDocument();
});

test("profile navigation fetches the new user and ignores stale responses", async () => {
    let resolveAlice!: (value: typeof alice) => void;
    const pendingAlice = new Promise<typeof alice>(resolve => { resolveAlice = resolve; });
    network.fetchUserIdByUsername.mockImplementation(username => username === "alice"
        ? pendingAlice : Promise.resolve({ id: "bob-id", month: 1, fullYear: 2025 }));
    page();
    fireEvent.click(screen.getByText("Next profile"));
    expect(await screen.findByText("February 2025")).toBeInTheDocument();
    await act(async () => { resolveAlice(alice); await pendingAlice; });
    expect(screen.getByText("February 2025")).toBeInTheDocument();
    expect(screen.queryByText("January 2024")).not.toBeInTheDocument();
    expect(network.fetchOffersForUserProfile).toHaveBeenCalledWith("bob");
});

test("body background is restored on leaving the profile", async () => {
    document.body.style.backgroundColor = "rgb(12, 13, 14)";
    const view = page();
    await screen.findByText("January 2024");
    expect(document.body.style.backgroundColor).toBe("rgb(250, 250, 250)");
    view.unmount();
    expect(document.body.style.backgroundColor).toBe("rgb(12, 13, 14)");
    document.body.style.backgroundColor = "";
});

test("missing profile displays the API error instead of stale content", async () => {
    network.fetchUserIdByUsername.mockRejectedValue(new Error("User not found"));
    page();
    expect(await screen.findByRole("alert")).toHaveTextContent("User not found");
    expect(screen.queryByText("January 2024")).not.toBeInTheDocument();
});

test("review filtering updates when the selected role changes", async () => {
    network.fetchSoldOffersWithId.mockResolvedValue([review]);
    page();
    fireEvent.click(await screen.findByText("100.00%"));
    expect(await screen.findByText("Title: Delivered account")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "As Buyer" }));
    await waitFor(() => expect(screen.queryByText("Title: Delivered account")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("radio", { name: "As Seller" }));
    expect(await screen.findByText("Title: Delivered account")).toBeInTheDocument();
});
