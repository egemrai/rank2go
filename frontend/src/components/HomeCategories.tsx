import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { Category } from "../models/category";
import * as OffersApi from "../network/offers_api";
import style from "../styles/HomeCategories.module.css";

const PAGE_SIZE = 10;

const CATEGORY_IMAGES: Partial<Record<string, string>> = {
    lol: "homepage_category_lol.png",
    valorant: "homepage_category_valorant.png",
};

const HomeCategories = () => {
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [page, setPage] = useState(0);

    useEffect(() => {
        let active = true;

        async function loadCategories() {
            try {
                const data = await OffersApi.fetchCategories();

                if (active) {
                    setCategories(data);
                    setPage(0);
                }
            } catch {
                if (active) {
                    setError("Categories could not be loaded.");
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        void loadCategories();

        return () => {
            active = false;
        };
    }, []);

    const pageCount = Math.ceil(categories.length / PAGE_SIZE);

    const pages = Array.from(
        { length: pageCount },
        (_, index) => categories.slice(
            index * PAGE_SIZE,
            (index + 1) * PAGE_SIZE
        )
    );

    return (
        <section
            className={style.section}
            aria-labelledby="home-categories-title"
            aria-roledescription="carousel"
        >
            <div className={style.header}>
                <h2 id="home-categories-title" className={style.title}>
                    Categories
                </h2>

                {pageCount > 1 && (
                    <div className={style.controls}>
                        <button
                            type="button"
                            className={style.arrowButton}
                            aria-label="Previous categories"
                            aria-controls="home-categories-slider"
                            disabled={page === 0}
                            onClick={() => setPage(value => Math.max(0, value - 1))}
                        >
                            <FiChevronLeft aria-hidden="true" />
                        </button>

                        <span className={style.pageNumber} aria-live="polite">
                            {page + 1} / {pageCount}
                        </span>

                        <button
                            type="button"
                            className={style.arrowButton}
                            aria-label="Next categories"
                            aria-controls="home-categories-slider"
                            disabled={page === pageCount - 1}
                            onClick={() => {
                                setPage(value => Math.min(pageCount - 1, value + 1));
                            }}
                        >
                            <FiChevronRight aria-hidden="true" />
                        </button>
                    </div>
                )}
            </div>

            {loading ? (
                <p role="status">Loading categories...</p>
            ) : error ? (
                <p role="alert">{error}</p>
            ) : categories.length === 0 ? (
                <p>No categories found.</p>
            ) : (
                <div
                    id="home-categories-slider"
                    className={style.viewport}
                >
                    <div
                        className={style.track}
                        style={{ transform: `translateX(-${page * 100}%)` }}
                    >
                        {pages.map((items, index) => (
                            <div
                                key={index}
                                className={style.gridPage}
                                aria-hidden={index !== page}
                            >
                                {items.map(category => {
                                    const image = CATEGORY_IMAGES[category.name.trim().toLowerCase()];

                                    return (
                                        <Link
                                            key={category._id}
                                            to={`/category/${encodeURIComponent(category.name)}`}
                                            className={`${style.card} ${image ? style.imageCard : ""}`}
                                            tabIndex={index === page ? 0 : -1}
                                        >
                                            {image && (
                                                <img
                                                    className={style.categoryImage}
                                                    src={`${process.env.PUBLIC_URL}/images/homepage/categories/${image}`}
                                                    alt=""
                                                    loading="lazy"
                                                    decoding="async"
                                                />
                                            )}
                                            <span className={style.categoryName}>
                                                {category.name}
                                            </span>
                                        </Link>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
};

export default HomeCategories;
