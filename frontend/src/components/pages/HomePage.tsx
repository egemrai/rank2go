import { useEffect } from "react";
import { Container } from "react-bootstrap";
import { FiHeadphones, FiShield, FiZap } from "react-icons/fi";
import HomeCategories from "../HomeCategories";
import HomeBrowsingHistory from "../HomeBrowsingHistory";
import style from "../../styles/HomePage.module.css";

const HomePage = () => {
    useEffect(() => {
        const previousBackground = document.body.style.backgroundColor;
        document.body.style.backgroundColor = "#FAFAFA";

        return () => {
            document.body.style.backgroundColor = previousBackground;
        };
    }, []);

    return (
        <main className={style.page}>
            <div className={style.hero}>
                <img
                    className={style.heroImage}
                    src={`${process.env.PUBLIC_URL}/images/home-hero.png`}
                    alt="Rank2Go gaming banner"
                    loading="eager"
                    decoding="async"
                />

            </div>

            <Container className={style.content}>
                <section
                    className={style.intro}
                    aria-labelledby="home-hero-title"
                >
                    <h1 id="home-hero-title">
                        Level up your game
                    </h1>
                    <p>
                        Discover games, accounts and services on Rank2Go.
                    </p>
                </section>

                <section
                    className={style.benefits}
                    aria-label="Our services"
                >
                    <div className={style.benefit}>
                        <span className={style.benefitIcon}>
                            <FiHeadphones aria-hidden="true" />
                        </span>

                        <div>
                            <h2>24/7 Support</h2>
                            <p>Help whenever you need it.</p>
                        </div>
                    </div>

                    <div className={style.benefit}>
                        <span className={style.benefitIcon}>
                            <FiShield aria-hidden="true" />
                        </span>

                        <div>
                            <h2>Secure Service</h2>
                            <p>Shop with confidence.</p>
                        </div>
                    </div>

                    <div className={style.benefit}>
                        <span className={style.benefitIcon}>
                            <FiZap aria-hidden="true" />
                        </span>

                        <div>
                            <h2>Fast Delivery</h2>
                            <p>Get back to gaming sooner.</p>
                        </div>
                    </div>
                </section>

                <HomeCategories />

                <HomeBrowsingHistory />
            </Container>
        </main>
    );
};

export default HomePage;
