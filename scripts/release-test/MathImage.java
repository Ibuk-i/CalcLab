import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

class MathImage {
    public static void main(String[] args) throws Exception {
        BufferedImage image = new BufferedImage(900, 400, BufferedImage.TYPE_INT_RGB);
        Graphics2D canvas = image.createGraphics();
        canvas.setColor(Color.WHITE);
        canvas.fillRect(0, 0, 900, 400);
        canvas.setColor(Color.BLACK);
        canvas.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 110));
        canvas.drawString("12 + 30", 220, 240);
        canvas.dispose();
        ImageIO.write(image, "png", new File("calclab-math.png"));
    }
}
