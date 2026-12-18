import { useCurrentReview } from "@/contexts/current-review";
import DualScreening from "@/pages/DualScreening";
import Screening from "@/pages/Screening";

const ScreeningRoute = () => {
  const { review } = useCurrentReview();
  return review.dualScreening ? <DualScreening /> : <Screening />;
};

export default ScreeningRoute;
