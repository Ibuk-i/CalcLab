import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

class MathImage {
    public static void main(String[] args) throws Exception {
        BufferedImage image = new BufferedImage(1280, 960, BufferedImage.TYPE_INT_RGB);
        Graphics2D canvas = image.createGraphics();
        canvas.setColor(Color.WHITE);
        canvas.fillRect(0, 0, image.getWidth(), image.getHeight());
        canvas.setColor(Color.BLACK);
        canvas.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 108));
        canvas.drawString("12 + 30", (1280 - canvas.getFontMetrics().stringWidth("12 + 30")) / 2, 515);
        canvas.dispose();
        ImageIO.write(image, "png", new File("calclab-math.png"));
    }
}
